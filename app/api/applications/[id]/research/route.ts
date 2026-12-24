import { NextResponse } from 'next/server'
import { createSupabaseServerClient, requireClerkUserId } from '@/lib/supabase-clerk'
import { researchCompany } from '@/lib/research/company-research'
import { dataUnavailableResponse, isMissingSupabaseEnv } from '@/lib/api/supabase-unavailable'
import { apiErrorBody } from '@/lib/api/error-codes'
import { logAndRespond, parseUuidParam } from '@/lib/api/route-errors'
import { enforceRateLimit, rateLimitHeaders } from '@/lib/security/rate-limit'

interface RouteParams {
  params: Promise<{ id: string }>
}

export async function POST(_request: Request, { params }: RouteParams) {
  try {
    const userId = await requireClerkUserId()
    const limited = await enforceRateLimit({
      key: `research:${userId}`,
      limit: 10,
      windowMs: 60 * 60 * 1000,
    })
    if (!limited.allowed) {
      return NextResponse.json(
        apiErrorBody('INVALID_INPUT', 'Too many research requests. Please try again later.'),
        { status: 429, headers: rateLimitHeaders(limited, 10) },
      )
    }

    const { id: rawId } = await params
    const id = parseUuidParam(rawId)
    if (!id) {
      return NextResponse.json(apiErrorBody('INVALID_INPUT', 'Invalid application id.'), { status: 400 })
    }
    const supabase = await createSupabaseServerClient()

    const { data: app, error: fetchError } = await supabase
      .from('job_applications')
      .select('*')
      .eq('id', id)
      .eq('user_id', userId)
      .maybeSingle()

    if (fetchError || !app) {
      return NextResponse.json(apiErrorBody('APPLICATION_NOT_FOUND', 'Application not found'), { status: 404 })
    }

    await supabase
      .from('job_applications')
      .update({ research_status: 'processing' })
      .eq('id', id)
      .eq('user_id', userId)

    try {
      const research = await researchCompany(app.company, app.job_title, app.job_description)
      const { data, error } = await supabase
        .from('job_applications')
        .update({
          company_research: research,
          research_status: 'complete',
        })
        .eq('id', id)
        .eq('user_id', userId)
        .select('*')
        .maybeSingle()

      if (error) {
        return logAndRespond(error, { code: 'SAVE_FAILED', fallback: 'Could not save company research.' })
      }
      if (!data) {
        return NextResponse.json(apiErrorBody('APPLICATION_NOT_FOUND', 'Application not found'), { status: 404 })
      }

      return NextResponse.json({ application: data })
    } catch (researchError) {
      await supabase
        .from('job_applications')
        .update({ research_status: 'failed' })
        .eq('id', id)
        .eq('user_id', userId)

      throw researchError
    }
  } catch (error: unknown) {
    if (isMissingSupabaseEnv(error)) {
      return dataUnavailableResponse()
    }
    return logAndRespond(error, { fallback: 'Could not research that company.' })
  }
}
