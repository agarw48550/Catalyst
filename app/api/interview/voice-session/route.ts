import { NextResponse } from 'next/server'
import { config } from '@/config'
import { createSupabaseServerClient, requireClerkUserId } from '@/lib/supabase-clerk'
import { interviewSessionSchema } from '@/lib/validations'
import { buildInterviewSystemInstruction, INTERVIEW_DURATION_MINUTES, INTERVIEW_QUESTION_COUNT } from '@/lib/interview/prompts'
import { buildCustomVocabulary, extractSkillKeywords, pickInterviewVoice } from '@/lib/interview/live-config'
import {
  createGeminiLiveEphemeralToken,
  GEMINI_LIVE_CONSTRAINED_WEBSOCKET_URL,
} from '@/lib/ai/gemini-ephemeral-token'
import type { CompanyResearch } from '@/lib/research/company-research'
import type { ResumeOutputLanguage } from '@/lib/validations'
import { dataUnavailableResponse, isMissingSupabaseEnv } from '@/lib/api/supabase-unavailable'

export async function POST(request: Request) {
  try {
    const userId = await requireClerkUserId()
    const { enforceRateLimit, rateLimitHeaders } = await import('@/lib/security/rate-limit')
    const limited = await enforceRateLimit({
      key: `interview:voice-session:${userId}`,
      limit: 20,
      windowMs: 60 * 60 * 1000,
    })
    if (!limited.allowed) {
      return NextResponse.json(
        { error: 'Too many interview sessions. Please try again later.' },
        { status: 429, headers: rateLimitHeaders(limited, 20) },
      )
    }

    if (!config.features.voiceInterview) {
      return NextResponse.json({ error: 'Voice interview is disabled' }, { status: 403 })
    }

    const apiKey = config.gemini.apiKey
    if (!apiKey) {
      return NextResponse.json({ error: 'Gemini API key not configured' }, { status: 500 })
    }

    const raw = await request.json()
    const parsed = interviewSessionSchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid input' },
        { status: 400 }
      )
    }

    const { applicationId, difficulty, language: languageOverride, pace } = parsed.data
    const supabase = await createSupabaseServerClient()

    const { data: application, error: appError } = await supabase
      .from('job_applications')
      .select('*')
      .eq('id', applicationId)
      .eq('user_id', userId)
      .single()

    if (appError || !application) {
      return NextResponse.json({ error: 'Application not found' }, { status: 404 })
    }

    if (!String(application.resume_text || '').trim()) {
      return NextResponse.json({ error: 'Save a resume for this job before starting the interview.' }, { status: 400 })
    }

    const language = (languageOverride || application.language) as ResumeOutputLanguage
    const customVocabulary = buildCustomVocabulary(
      application.job_title,
      application.company,
      extractSkillKeywords(application.resume_text, application.job_description),
    )

    const systemInstruction = buildInterviewSystemInstruction({
      jobTitle: application.job_title,
      company: application.company,
      jobDescription: application.job_description,
      resumeText: application.resume_text,
      language,
      difficulty,
      pace,
      companyResearch: application.company_research as CompanyResearch | null,
    })

    const { data: session, error: sessionError } = await supabase
      .from('interview_sessions')
      .insert({
        user_id: userId,
        type: 'live-voice',
        status: 'in_progress',
        job_application_id: applicationId,
        difficulty,
        transcript: [],
      })
      .select('id')
      .single()

    if (sessionError || !session) {
      return NextResponse.json({ error: sessionError?.message || 'Failed to create session' }, { status: 500 })
    }

    // Never return GEMINI_API_KEY to the browser. Mint a short-lived Live token instead.
    const ephemeral = await createGeminiLiveEphemeralToken({
      apiKey,
      uses: 5,
      expireMinutes: 30,
      newSessionExpireMinutes: 5,
    })

    // Pick once per session — client must reuse this voice for reconnects; never show it in UI.
    const voiceName = pickInterviewVoice(language)

    return NextResponse.json({
      sessionId: session.id,
      authToken: ephemeral.name,
      model: config.gemini.liveModel,
      systemInstruction,
      websocketUrl: GEMINI_LIVE_CONSTRAINED_WEBSOCKET_URL,
      questionCount: INTERVIEW_QUESTION_COUNT[difficulty],
      durationMinutes: INTERVIEW_DURATION_MINUTES[difficulty],
      language,
      pace,
      customVocabulary,
      voiceName,
    })
  } catch (error: unknown) {
    if (isMissingSupabaseEnv(error)) {
      return dataUnavailableResponse()
    }
    const message = error instanceof Error ? error.message : 'Failed to create voice session'
    const status = message === 'Unauthorized' ? 401 : 500
    return NextResponse.json({ error: message }, { status })
  }
}
