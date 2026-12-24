import type { Language } from './languages'
import { homeLandingExtra } from './home-landing-extra'

/** Pre-login landing copy — merge into translations per language. */
export const homeLandingEn = {
  'home.title': 'Build a resume for the job, then practice the interview.',
  'home.subtitle':
    'Catalyst is a free career workspace: save a role, draft or tailor a resume for it, and rehearse with live AI — in the language you choose.',

  'home.showcase.label': 'Main feature',
  'home.showcase.title': 'Resume builder and tailor, built around each job.',
  'home.showcase.lead':
    'Start from a blank resume or import what you already have. Then match the draft to one saved role with clear tips on look, length, and wording.',
  'home.showcase.build.title': 'Step-by-step builder',
  'home.showcase.build.desc':
    'Add contact, experience, education, and skills in short sections. Preview as you go, then use the draft on a saved job.',
  'home.showcase.tailor.title': 'Tailor for one role',
  'home.showcase.tailor.desc':
    'Paste or keep the job description with the application. Get a review first, then choose to edit yourself or approve an AI rewrite.',
  'home.showcase.import.title': 'Bring an existing resume',
  'home.showcase.import.desc':
    'Upload a PDF, paste text, or start from a Google Docs or Canva link when that import path is enabled for your account.',
  'home.showcase.point1': 'One resume draft per saved job, so versions stay organized.',
  'home.showcase.point2': 'Review tips before any AI rewrite — you stay in control.',
  'home.showcase.point3': 'Works with the languages Catalyst supports for AI features.',
  'home.showcase.cta': 'Start with a free account',

  'home.preview.label': 'Product preview',
  'home.preview.title': 'See the flow before you sign in.',
  'home.preview.lead':
    'These are interface sketches of the live product — not customer stories or scores. Sign in to use the real tools on your own jobs.',
  'home.preview.resumeTitle': 'Resume builder',
  'home.preview.resumeHint': 'Sections, preview, then attach to a job',
  'home.preview.tailorTitle': 'Resume tailor',
  'home.preview.tailorHint': 'Review tips, then optional rewrite with consent',
  'home.preview.interviewTitle': 'Live interview',
  'home.preview.interviewHint': 'Practice out loud, then read a text report',
  'home.preview.panelContact': 'Contact',
  'home.preview.panelExperience': 'Experience',
  'home.preview.panelSkills': 'Skills',
  'home.preview.tipHeading': 'Review tips',
  'home.preview.tip1': 'Lead with the skill the job listing repeats.',
  'home.preview.tip2': 'Keep student resumes to one clear page when you can.',
  'home.preview.tip3': 'Swap generic verbs for what you actually did.',
  'home.preview.interviewCue': 'Question in progress',
  'home.preview.interviewLine': 'Tell me about a project you are proud of.',

  'home.how.title': 'Four calm steps',
  'home.how.lead': 'From a free account to a saved role, a tailored resume, and interview practice — one clear path.',
  'home.how.step4.title': 'Practice the interview',
  'home.how.step4.desc':
    'Use live voice or text practice for that same job, then open a written coaching report.',

  'home.audience.label': 'Teens and adults',
  'home.audience.title': 'The same workspace, tuned by age.',
  'home.audience.lead':
    'You set your age once. Catalyst uses it only to shape search and eligibility — never to show employers your age.',
  'home.audience.teen.title': 'Under 18',
  'home.audience.teen.desc':
    'Job and internship search opens from age 12. Results favor school-friendly placements, and you can find companies with a history of hosting high-school interns to cold-email yourself.',
  'home.audience.teen.b1': 'School-friendly listings when they exist',
  'home.audience.teen.b2': 'Company outreach cards with public contact clues',
  'home.audience.teen.b3': 'Resume and interview tools still work on each saved role',
  'home.audience.adult.title': '18 and over',
  'home.audience.adult.desc':
    'Full job and internship search, saved applications, resume tailor, and live interview practice on every role you keep.',
  'home.audience.adult.b1': 'Matched listings from several public sources',
  'home.audience.adult.b2': 'Resume builder, import, and tailor per job',
  'home.audience.adult.b3': 'Live or text interview practice with a report',

  'home.trust.label': 'Trust and privacy',
  'home.trust.title': 'What we collect, and why.',
  'home.trust.lead':
    'Plain facts about the product as it ships today — no marketing scores, no invented reviews.',
  'home.trust.age.title': 'Age stays private',
  'home.trust.age.desc':
    'Age or date of birth only shapes search eligibility and under-18 results. It is not shown to employers.',
  'home.trust.data.title': 'Your drafts stay with your account',
  'home.trust.data.desc':
    'Saved jobs, resume drafts, and interview session notes live in your signed-in workspace so you can return to them.',
  'home.trust.inactive.title': 'Quiet cleanup after long inactivity',
  'home.trust.inactive.desc':
    'If an account sits unused for about a month, Catalyst warns first, then removes stored app data. Sign-in accounts are kept so you can return later.',
  'home.trust.ai.title': 'AI changes need your say',
  'home.trust.ai.desc':
    'Resume review shows tips first. An AI rewrite runs only after you approve. Live interview reports summarize the practice you just finished.',

  'home.faq.label': 'FAQ',
  'home.faq.title': 'Common questions',
  'home.faq.q1': 'Is Catalyst free?',
  'home.faq.a1': 'Yes. The live product — saved jobs, resume tools, and interview practice — is free to use with an account.',
  'home.faq.q2': 'Do I need a resume before I start?',
  'home.faq.a2':
    'No. You can build one in Catalyst, upload a PDF, paste text, or import from supported link types when those options are on.',
  'home.faq.q3': 'Which languages work?',
  'home.faq.a3':
    'The site UI is available in eleven languages. Resume tailor and live interview follow the language you pick for each application.',
  'home.faq.q4': 'What is different if I am under 18?',
  'home.faq.a4':
    'Search opens from age 12 and prefers school-friendly roles. You can also look up companies that have hosted high-school interns and draft a cold email to send yourself.',
  'home.faq.q5': 'Does Catalyst email employers for me?',
  'home.faq.a5':
    'No. Cold-email drafts are for you to copy or open in your own inbox. Direct Gmail send stays behind a feature flag until that connection is enabled.',
  'home.faq.q6': 'Where do I go after sign-in?',
  'home.faq.a6':
    'You land on the jobs dashboard — the hub for saved roles, resume work, and interview practice.',

  'home.final.title': 'Ready when you are.',
  'home.final.lead':
    'Create a free account, save one role, and open the resume tools that sit behind every application.',
  'home.final.cta': 'Create free account',
  'home.final.secondary': 'Browse open jobs first',
} as const

export type HomeLandingKey = keyof typeof homeLandingEn

/** Non-English packs — keep every key from homeLandingEn. */
export const homeLandingByLanguage: Record<Exclude<Language, 'en'>, Record<HomeLandingKey, string>> = {
  hi: {
    'home.title': 'नौकरी के लिए रिज़्यूमे बनाएँ, फिर इंटरव्यू का अभ्यास करें।',
    'home.subtitle':
      'Catalyst एक मुफ़्त करियर वर्कस्पेस है: भूमिका सहेजें, उसके लिए रिज़्यूमे बनाएँ या टेलर करें, और चुनी भाषा में लाइव AI से अभ्यास करें।',
    'home.showcase.label': 'मुख्य सुविधा',
    'home.showcase.title': 'रिज़्यूमे बिल्डर और टेलर — हर नौकरी के इर्द-गिर्द।',
    'home.showcase.lead':
      'खाली रिज़्यूमे से शुरू करें या जो है उसे इंपोर्ट करें। फिर एक सहेजी भूमिका से मिलाएँ — रूप, लंबाई और शब्दों पर साफ़ सुझावों के साथ।',
    'home.showcase.build.title': 'कदम-दर-कदम बिल्डर',
    'home.showcase.build.desc':
      'संपर्क, अनुभव, शिक्षा और कौशल छोटे खंडों में जोड़ें। देखते हुए बनाएँ, फिर सहेजी नौकरी पर इस्तेमाल करें।',
    'home.showcase.tailor.title': 'एक भूमिका के लिए टेलर',
    'home.showcase.tailor.desc':
      'जॉब विवरण आवेदन के साथ रखें। पहले समीक्षा देखें, फिर खुद संपादित करें या AI पुनर्लेखन को मंज़ूरी दें।',
    'home.showcase.import.title': 'मौजूदा रिज़्यूमे लाएँ',
    'home.showcase.import.desc':
      'PDF अपलोड करें, टेक्स्ट चिपकाएँ, या जब खाते में उपलब्ध हो तो Google Docs या Canva लिंक से शुरू करें।',
    'home.showcase.point1': 'हर सहेजी नौकरी का अपना ड्राफ़्ट — संस्करण व्यवस्थित रहते हैं।',
    'home.showcase.point2': 'किसी भी AI पुनर्लेखन से पहले सुझाव — नियंत्रण आपके पास।',
    'home.showcase.point3': 'Catalyst की AI भाषाओं के साथ काम करता है।',
    'home.showcase.cta': 'मुफ़्त खाते से शुरू करें',
    'home.preview.label': 'उत्पाद झलक',
    'home.preview.title': 'साइन इन से पहले प्रवाह देखें।',
    'home.preview.lead':
      'ये लाइव उत्पाद के इंटरफ़ेस स्केच हैं — ग्राहक कहानियाँ या स्कोर नहीं। असली टूल अपनी नौकरियों पर साइन इन के बाद मिलते हैं।',
    'home.preview.resumeTitle': 'रिज़्यूमे बिल्डर',
    'home.preview.resumeHint': 'खंड, पूर्वावलोकन, फिर नौकरी से जोड़ें',
    'home.preview.tailorTitle': 'रिज़्यूमे टेलर',
    'home.preview.tailorHint': 'समीक्षा सुझाव, फिर सहमति से वैकल्पिक पुनर्लेखन',
    'home.preview.interviewTitle': 'लाइव इंटरव्यू',
    'home.preview.interviewHint': 'बोलकर अभ्यास, फिर टेक्स्ट रिपोर्ट',
    'home.preview.panelContact': 'संपर्क',
    'home.preview.panelExperience': 'अनुभव',
    'home.preview.panelSkills': 'कौशल',
    'home.preview.tipHeading': 'समीक्षा सुझाव',
    'home.preview.tip1': 'जॉब लिस्टिंग में दोहराए कौशल से शुरुआत करें।',
    'home.preview.tip2': 'छात्र रिज़्यूमे जहाँ हो एक साफ़ पृष्ठ पर रखें।',
    'home.preview.tip3': 'सामान्य क्रियाओं की जगह वह लिखें जो आपने सच में किया।',
    'home.preview.interviewCue': 'प्रश्न चल रहा है',
    'home.preview.interviewLine': 'उस परियोजना के बारे में बताएँ जिस पर आपको गर्व है।',
    'home.how.title': 'चार शांत कदम',
    'home.how.lead': 'मुफ़्त खाते से सहेजी भूमिका, टेलर किए रिज़्यूमे और इंटरव्यू अभ्यास तक — एक साफ़ रास्ता।',
    'home.how.step4.title': 'इंटरव्यू का अभ्यास करें',
    'home.how.step4.desc': 'उसी नौकरी के लिए लाइव आवाज़ या टेक्स्ट अभ्यास करें, फिर लिखित कोचिंग रिपोर्ट खोलें।',
    'home.audience.label': 'किशोर और वयस्क',
    'home.audience.title': 'एक ही वर्कस्पेस, उम्र के अनुसार।',
    'home.audience.lead':
      'उम्र एक बार सेट करें। Catalyst इसे केवल खोज और पात्रता के लिए उपयोग करता है — नियोक्ताओं को उम्र नहीं दिखाता।',
    'home.audience.teen.title': '18 से कम',
    'home.audience.teen.desc':
      'नौकरी और इंटर्नशिप खोज 12 वर्ष से खुलती है। परिणाम स्कूल-अनुकूल स्थानों को प्राथमिकता देते हैं, और आप हाई-स्कूल इंटर्न रखने वाले संगठनों को स्वयं कोल्ड-ईमेल करने के लिए खोज सकते हैं।',
    'home.audience.teen.b1': 'स्कूल-अनुकूल लिस्टिंग जब उपलब्ध हों',
    'home.audience.teen.b2': 'सार्वजनिक संपर्क संकेतों वाले आउटरीच कार्ड',
    'home.audience.teen.b3': 'हर सहेजी भूमिका पर रिज़्यूमे और इंटरव्यू टूल',
    'home.audience.adult.title': '18 और अधिक',
    'home.audience.adult.desc':
      'पूरी नौकरी और इंटर्नशिप खोज, सहेजे आवेदन, रिज़्यूमे टेलर, और हर रखी भूमिका पर लाइव इंटरव्यू अभ्यास।',
    'home.audience.adult.b1': 'कई सार्वजनिक स्रोतों से मेल खाती लिस्टिंग',
    'home.audience.adult.b2': 'प्रति नौकरी बिल्डर, इंपोर्ट और टेलर',
    'home.audience.adult.b3': 'रिपोर्ट के साथ लाइव या टेक्स्ट इंटरव्यू अभ्यास',
    'home.trust.label': 'विश्वास और गोपनीयता',
    'home.trust.title': 'हम क्या रखते हैं, और क्यों।',
    'home.trust.lead': 'आज शिप हो रहे उत्पाद के सादे तथ्य — कोई मार्केटिंग स्कोर या गढ़ी समीक्षा नहीं।',
    'home.trust.age.title': 'उम्र निजी रहती है',
    'home.trust.age.desc':
      'उम्र या जन्मतिथि केवल खोज पात्रता और 18-से-कम परिणामों को आकार देती है। नियोक्ताओं को नहीं दिखती।',
    'home.trust.data.title': 'ड्राफ़्ट आपके खाते में रहते हैं',
    'home.trust.data.desc':
      'सहेजी नौकरियाँ, रिज़्यूमे ड्राफ़्ट और इंटरव्यू नोट्स आपके साइन-इन वर्कस्पेस में रहते हैं ताकि आप लौट सकें।',
    'home.trust.inactive.title': 'लंबी निष्क्रियता के बाद शांत सफ़ाई',
    'home.trust.inactive.desc':
      'लगभग एक महीने बिना उपयोग पर Catalyst पहले चेतावनी देता है, फिर संग्रहीत ऐप डेटा हटाता है। साइन-इन खाते रखे जाते हैं।',
    'home.trust.ai.title': 'AI बदलाव के लिए आपकी सहमति',
    'home.trust.ai.desc':
      'रिज़्यूमे समीक्षा पहले सुझाव दिखाती है। AI पुनर्लेखन तभी जब आप मंज़ूर करें। लाइव इंटरव्यू रिपोर्ट उसी अभ्यास का सार है।',
    'home.faq.label': 'प्रश्न',
    'home.faq.title': 'अक्सर पूछे जाने वाले प्रश्न',
    'home.faq.q1': 'क्या Catalyst मुफ़्त है?',
    'home.faq.a1': 'हाँ। लाइव उत्पाद — सहेजी नौकरियाँ, रिज़्यूमे टूल और इंटरव्यू अभ्यास — खाते के साथ मुफ़्त हैं।',
    'home.faq.q2': 'क्या शुरू करने से पहले रिज़्यूमे ज़रूरी है?',
    'home.faq.a2':
      'नहीं। Catalyst में बनाएँ, PDF अपलोड करें, टेक्स्ट चिपकाएँ, या समर्थित लिंक से इंपोर्ट करें जब वे विकल्प चालू हों।',
    'home.faq.q3': 'कौन सी भाषाएँ काम करती हैं?',
    'home.faq.a3':
      'साइट UI ग्यारह भाषाओं में उपलब्ध है। रिज़्यूमे टेलर और लाइव इंटरव्यू प्रत्येक आवेदन की चुनी भाषा का अनुसरण करते हैं।',
    'home.faq.q4': '18 से कम होने पर क्या अलग है?',
    'home.faq.a4':
      'खोज 12 वर्ष से खुलती है और स्कूल-अनुकूल भूमिकाओं को प्राथमिकता देती है। आप हाई-स्कूल इंटर्न रखने वाली कंपनियाँ भी ढूँढकर स्वयं कोल्ड ईमेल ड्राफ़्ट कर सकते हैं।',
    'home.faq.q5': 'क्या Catalyst नियोक्ताओं को मेरे लिए ईमेल भेजता है?',
    'home.faq.a5':
      'नहीं। कोल्ड-ईमेल ड्राफ़्ट आप कॉपी करें या अपने इनबॉक्स में खोलें। सीधा Gmail भेजना फ़ीचर फ़्लैग के पीछे रहता है जब तक कनेक्शन सक्षम न हो।',
    'home.faq.q6': 'साइन इन के बाद मैं कहाँ जाता हूँ?',
    'home.faq.a6':
      'जॉब्स डैशबोर्ड पर — सहेजी भूमिकाओं, रिज़्यूमे काम और इंटरव्यू अभ्यास का केंद्र।',
    'home.final.title': 'जब आप तैयार हों।',
    'home.final.lead': 'मुफ़्त खाता बनाएँ, एक भूमिका सहेजें, और हर आवेदन के पीछे के रिज़्यूमे टूल खोलें।',
    'home.final.cta': 'मुफ़्त खाता बनाएँ',
    'home.final.secondary': 'पहले खुली नौकरियाँ देखें',
  },
  mr: {
    'home.title': 'नोकरीसाठी रेझ्युमे तयार करा, मग मुलाखतीचा सराव करा.',
    'home.subtitle':
      'Catalyst हे मोफत करिअर वर्कस्पेस आहे: भूमिका जतन करा, त्यासाठी रेझ्युमे तयार किंवा टेलर करा, आणि निवडलेल्या भाषेत लाइव्ह AI सोबत सराव करा.',
    'home.showcase.label': 'मुख्य वैशिष्ट्य',
    'home.showcase.title': 'रेझ्युमे बिल्डर आणि टेलर — प्रत्येक नोकरीभोवती.',
    'home.showcase.lead':
      'रिकाम्या रेझ्युमेने सुरू करा किंवा जे आहे ते आयात करा. मग एका जतन केलेल्या भूमिकेशी जुळवा — रूप, लांबी आणि शब्दांबाबत स्पष्ट सूचनांसह.',
    'home.showcase.build.title': 'पायरी-पायरीने बिल्डर',
    'home.showcase.build.desc':
      'संपर्क, अनुभव, शिक्षण आणि कौशल्ये लहान विभागांत जोडा. पाहत तयार करा, मग जतन नोकरीवर वापरा.',
    'home.showcase.tailor.title': 'एका भूमिकेसाठी टेलर',
    'home.showcase.tailor.desc':
      'जॉब वर्णन अर्जासोबत ठेवा. आधी पुनरावलोकन पहा, मग स्वतः संपादित करा किंवा AI पुनर्लेखनाला मंजुरी द्या.',
    'home.showcase.import.title': 'अस्तित्वात असलेला रेझ्युमे आणा',
    'home.showcase.import.desc':
      'PDF अपलोड करा, मजकूर पेस्ट करा, किंवा खात्यात उपलब्ध असल्यास Google Docs किंवा Canva लिंकने सुरू करा.',
    'home.showcase.point1': 'प्रत्येक जतन नोकरीचा स्वतःचा मसुदा — आवृत्त्या व्यवस्थित राहतात.',
    'home.showcase.point2': 'कोणत्याही AI पुनर्लेखनापूर्वी सूचना — नियंत्रण तुमच्याकडे.',
    'home.showcase.point3': 'Catalyst च्या AI भाषांसोबत काम करते.',
    'home.showcase.cta': 'मोफत खात्याने सुरू करा',
    'home.preview.label': 'उत्पाद पूर्वावलोकन',
    'home.preview.title': 'साइन इन करण्यापूर्वी प्रवाह पहा.',
    'home.preview.lead':
      'हे लाइव्ह उत्पादनाचे इंटरफेस स्केच आहेत — ग्राहक कथा किंवा स्कोअर नाहीत. खरे टूल तुमच्या नोकऱ्यांवर साइन इन नंतर मिळतात.',
    'home.preview.resumeTitle': 'रेझ्युमे बिल्डर',
    'home.preview.resumeHint': 'विभाग, पूर्वावलोकन, मग नोकरीशी जोडा',
    'home.preview.tailorTitle': 'रेझ्युमे टेलर',
    'home.preview.tailorHint': 'पुनरावलोकन सूचना, मग संमतीने पर्यायी पुनर्लेखन',
    'home.preview.interviewTitle': 'लाइव्ह मुलाखत',
    'home.preview.interviewHint': 'बोलून सराव, मग मजकूर अहवाल',
    'home.preview.panelContact': 'संपर्क',
    'home.preview.panelExperience': 'अनुभव',
    'home.preview.panelSkills': 'कौशल्ये',
    'home.preview.tipHeading': 'पुनरावलोकन सूचना',
    'home.preview.tip1': 'जॉब लिस्टिंगमध्ये वारंवार येणाऱ्या कौशल्याने सुरुवात करा.',
    'home.preview.tip2': 'विद्यार्थी रेझ्युमे शक्यतो एका स्पष्ट पानावर ठेवा.',
    'home.preview.tip3': 'सामान्य क्रियापदांऐवजी तुम्ही खरोखर केलेले लिहा.',
    'home.preview.interviewCue': 'प्रश्न सुरू आहे',
    'home.preview.interviewLine': 'तुम्हाला अभिमान वाटणाऱ्या प्रकल्पाबद्दल सांगा.',
    'home.how.title': 'चार शांत पावले',
    'home.how.lead': 'मोफत खात्यापासून जतन भूमिका, टेलर केलेला रेझ्युमे आणि मुलाखत सरावापर्यंत — एक स्पष्ट मार्ग।',
    'home.how.step4.title': 'मुलाखतीचा सराव करा',
    'home.how.step4.desc': 'त्याच नोकरीसाठी लाइव्ह आवाज किंवा मजकूर सराव करा, मग लेखी कोचिंग अहवाल उघडा.',
    'home.audience.label': 'किशोर आणि प्रौढ',
    'home.audience.title': 'एकच वर्कस्पेस, वयानुसार.',
    'home.audience.lead':
      'वय एकदा सेट करा. Catalyst ते फक्त शोध आणि पात्रतेसाठी वापरते — नियोक्त्यांना वय दाखवत नाही.',
    'home.audience.teen.title': '१८ पेक्षा कमी',
    'home.audience.teen.desc':
      'नोकरी आणि इंटर्नशिप शोध वयाच्या १२ पासून उघडतो. निकाल शाळा-अनुकूल संधींना प्राधान्य देतात, आणि तुम्ही हायस्कूल इंटर्न ठेवणाऱ्या कंपन्या शोधून स्वतः कोल्ड-ईमेल करू शकता.',
    'home.audience.teen.b1': 'शाळा-अनुकूल यादी उपलब्ध असल्यास',
    'home.audience.teen.b2': 'सार्वजनिक संपर्क संकेतांसह आउटरीच कार्डे',
    'home.audience.teen.b3': 'प्रत्येक जतन भूमिकेवर रेझ्युमे आणि मुलाखत साधने',
    'home.audience.adult.title': '१८ आणि अधिक',
    'home.audience.adult.desc':
      'पूर्ण नोकरी आणि इंटर्नशिप शोध, जतन अर्ज, रेझ्युमे टेलर, आणि ठेवलेल्या प्रत्येक भूमिकेवर लाइव्ह मुलाखत सराव.',
    'home.audience.adult.b1': 'अनेक सार्वजनिक स्रोतांतून जुळणाऱ्या याद्या',
    'home.audience.adult.b2': 'प्रति नोकरी बिल्डर, आयात आणि टेलर',
    'home.audience.adult.b3': 'अहवालासह लाइव्ह किंवा मजकूर मुलाखत सराव',
    'home.trust.label': 'विश्वास आणि गोपनीयता',
    'home.trust.title': 'आम्ही काय ठेवतो, आणि का.',
    'home.trust.lead': 'आज शिप होत असलेल्या उत्पादनाचे साधे तथ्य — मार्केटिंग स्कोअर किंवा बनावट समीक्षा नाहीत.',
    'home.trust.age.title': 'वय खाजगी राहते',
    'home.trust.age.desc':
      'वय किंवा जन्मदिनांक फक्त शोध पात्रता आणि १८-पेक्षा-कमी निकाल आकारते. नियोक्त्यांना दिसत नाही.',
    'home.trust.data.title': 'मसुदे तुमच्या खात्यात राहतात',
    'home.trust.data.desc':
      'जतन नोकऱ्या, रेझ्युमे मसुदे आणि मुलाखत टिपणे तुमच्या साइन-इन वर्कस्पेसमध्ये राहतात जेणेकरून तुम्ही परत येऊ शकता.',
    'home.trust.inactive.title': 'दीर्घ निष्क्रियतेनंतर शांत साफसफाई',
    'home.trust.inactive.desc':
      'सुमारे एक महिना वापर नसल्यास Catalyst आधी इशारा देते, मग साठवलेला अॅप डेटा काढते. साइन-इन खाती ठेवली जातात.',
    'home.trust.ai.title': 'AI बदलांसाठी तुमची संमती',
    'home.trust.ai.desc':
      'रेझ्युमे पुनरावलोकन आधी सूचना दाखवते. AI पुनर्लेखन तुम्ही मंजूर केल्यावरच. लाइव्ह मुलाखत अहवाल त्याच सरावाचा सारांश आहे.',
    'home.faq.label': 'प्रश्न',
    'home.faq.title': 'वारंवार विचारले जाणारे प्रश्न',
    'home.faq.q1': 'Catalyst मोफत आहे का?',
    'home.faq.a1': 'हो. लाइव्ह उत्पादन — जतन नोकऱ्या, रेझ्युमे साधने आणि मुलाखत सराव — खात्यासह मोफत आहे.',
    'home.faq.q2': 'सुरू करण्यापूर्वी रेझ्युमे हवा का?',
    'home.faq.a2':
      'नाही. Catalyst मध्ये तयार करा, PDF अपलोड करा, मजकूर पेस्ट करा, किंवा पर्याय चालू असताना समर्थित लिंकने आयात करा.',
    'home.faq.q3': 'कोणत्या भाषा काम करतात?',
    'home.faq.a3':
      'साइट UI अकरा भाषांत उपलब्ध आहे. रेझ्युमे टेलर आणि लाइव्ह मुलाखत प्रत्येक अर्जाची निवडलेली भाषा अनुसरतात.',
    'home.faq.q4': '१८ पेक्षा कमी असल्यास काय वेगळे?',
    'home.faq.a4':
      'शोध वयाच्या १२ पासून उघडतो आणि शाळा-अनुकूल भूमिका प्राधान्य देतो. हायस्कूल इंटर्न ठेवणाऱ्या कंपन्या शोधून स्वतः कोल्ड ईमेल मसुदाही करू शकता.',
    'home.faq.q5': 'Catalyst नियोक्त्यांना माझ्यासाठी ईमेल पाठवते का?',
    'home.faq.a5':
      'नाही. कोल्ड-ईमेल मसुदे तुम्ही कॉपी करा किंवा स्वतःच्या इनबॉक्समध्ये उघडा. थेट Gmail पाठवणे कनेक्शन सक्षम होईपर्यंत फ्लॅगमागे राहते.',
    'home.faq.q6': 'साइन इन नंतर मी कुठे जातो?',
    'home.faq.a6': 'जॉब्स डॅशबोर्डवर — जतन भूमिका, रेझ्युमे काम आणि मुलाखत सरावाचे केंद्र.',
    'home.final.title': 'जेव्हा तुम्ही तयार असाल.',
    'home.final.lead': 'मोफत खाते तयार करा, एक भूमिका जतन करा, आणि प्रत्येक अर्जामागील रेझ्युमे साधने उघडा.',
    'home.final.cta': 'मोफत खाते तयार करा',
    'home.final.secondary': 'आधी खुल्या नोकऱ्या पहा',
  },
  or: {
    'home.title': 'ଚାକିରି ପାଇଁ ରିଜ୍ୟୁମେ ତିଆରି କରନ୍ତୁ, ତାପରେ ସାକ୍ଷାତକାର ଅଭ୍ୟାସ କରନ୍ତୁ।',
    'home.subtitle':
      'Catalyst ଏକ ମାଗଣା କ୍ୟାରିୟର ୱର୍କସ୍ପେସ୍: ଭୂମିକା ସେଭ୍ କରନ୍ତୁ, ତା’ ପାଇଁ ରିଜ୍ୟୁମେ ତିଆରି କିମ୍ବା ଟେଲର୍ କରନ୍ତୁ, ଏବଂ ବାଛିଥିବା ଭାଷାରେ ଲାଇଭ୍ AI ସହ ଅଭ୍ୟାସ କରନ୍ତୁ।',
    'home.showcase.label': 'ମୁଖ୍ୟ ବିଶେଷତା',
    'home.showcase.title': 'ରିଜ୍ୟୁମେ ବିଲ୍ଡର୍ ଓ ଟେଲର୍ — ପ୍ରତି ଚାକିରି ଚାରିପାଖେ।',
    'home.showcase.lead':
      'ଖାଲି ରିଜ୍ୟୁମେରୁ ଆରମ୍ଭ କରନ୍ତୁ କିମ୍ବା ଥିବା ଫାଇଲ୍ ଇମ୍ପୋର୍ଟ କରନ୍ତୁ। ତାପରେ ଗୋଟିଏ ସେଭ୍ ଭୂମିକା ସହ ମେଳ କରନ୍ତୁ — ରୂପ, ଲମ୍ବ ଓ ଶବ୍ଦ ଉପରେ ସ୍ପଷ୍ଟ ପରାମର୍ଶ ସହ।',
    'home.showcase.build.title': 'ପାଦେ ପାଦେ ବିଲ୍ଡର୍',
    'home.showcase.build.desc':
      'ଯୋଗାଯୋଗ, ଅଭିଜ୍ଞତା, ଶିକ୍ଷା ଓ କୌଶଳ ଛୋଟ ବିଭାଗରେ ଯୋଡ଼ନ୍ତୁ। ଦେଖି ତିଆରି କରନ୍ତୁ, ତାପରେ ସେଭ୍ ଚାକିରିରେ ବ୍ୟବହାର କରନ୍ତୁ।',
    'home.showcase.tailor.title': 'ଗୋଟିଏ ଭୂମିକା ପାଇଁ ଟେଲର୍',
    'home.showcase.tailor.desc':
      'ଜବ୍ ବିବରଣୀ ଆବେଦନ ସହ ରଖନ୍ତୁ। ପ୍ରଥମେ ସମୀକ୍ଷା ଦେଖନ୍ତୁ, ତାପରେ ନିଜେ ସମ୍ପାଦନ କରନ୍ତୁ କିମ୍ବା AI ପୁନର୍ଲେଖନକୁ ଅନୁମୋଦନ ଦିଅନ୍ତୁ।',
    'home.showcase.import.title': 'ଥିବା ରିଜ୍ୟୁମେ ଆଣନ୍ତୁ',
    'home.showcase.import.desc':
      'PDF ଅପଲୋଡ୍ କରନ୍ତୁ, ପାଠ୍ୟ ଲଗାନ୍ତୁ, କିମ୍ବା ଖାତାରେ ଉପଲବ୍ଧ ହେଲେ Google Docs କିମ୍ବା Canva ଲିଙ୍କରୁ ଆରମ୍ଭ କରନ୍ତୁ।',
    'home.showcase.point1': 'ପ୍ରତି ସେଭ୍ ଚାକିରିର ନିଜ ଡ୍ରାଫ୍ଟ — ସଂସ୍କରଣ ସୁବ୍ୟବସ୍ଥିତ ରହେ।',
    'home.showcase.point2': 'ଯେକୌଣସି AI ପୁନର୍ଲେଖନ ପୂର୍ବରୁ ପରାମର୍ଶ — ନିୟନ୍ତ୍ରଣ ଆପଣଙ୍କ ପାଖରେ।',
    'home.showcase.point3': 'Catalyst ର AI ଭାଷା ସହ କାମ କରେ।',
    'home.showcase.cta': 'ମାଗଣା ଖାତାରୁ ଆରମ୍ଭ କରନ୍ତୁ',
    'home.preview.label': 'ଉତ୍ପାଦ ପୂର୍ବାବଲୋକନ',
    'home.preview.title': 'ସାଇନ୍ ଇନ୍ ପୂର୍ବରୁ ପ୍ରବାହ ଦେଖନ୍ତୁ।',
    'home.preview.lead':
      'ଏଗୁଡ଼ିକ ଲାଇଭ୍ ଉତ୍ପାଦର ଇଣ୍ଟରଫେସ୍ ସ୍କେଚ୍ — ଗ୍ରାହକ କାହାଣୀ କିମ୍ବା ସ୍କୋର୍ ନୁହେଁ। ପ୍ରକୃତ ଟୁଲ୍ ଆପଣଙ୍କ ଚାକିରିରେ ସାଇନ୍ ଇନ୍ ପରେ ମିଳେ।',
    'home.preview.resumeTitle': 'ରିଜ୍ୟୁମେ ବିଲ୍ଡର୍',
    'home.preview.resumeHint': 'ବିଭାଗ, ପୂର୍ବାବଲୋକନ, ତାପରେ ଚାକିରି ସହ ଯୋଡ଼ନ୍ତୁ',
    'home.preview.tailorTitle': 'ରିଜ୍ୟୁମେ ଟେଲର୍',
    'home.preview.tailorHint': 'ସମୀକ୍ଷା ପରାମର୍ଶ, ତାପରେ ସମ୍ମତିରେ ବୈକଳ୍ପିକ ପୁନର୍ଲେଖନ',
    'home.preview.interviewTitle': 'ଲାଇଭ୍ ସାକ୍ଷାତକାର',
    'home.preview.interviewHint': 'କହି ଅଭ୍ୟାସ, ତାପରେ ପାଠ୍ୟ ରିପୋର୍ଟ',
    'home.preview.panelContact': 'ଯୋଗାଯୋଗ',
    'home.preview.panelExperience': 'ଅଭିଜ୍ଞତା',
    'home.preview.panelSkills': 'କୌଶଳ',
    'home.preview.tipHeading': 'ସମୀକ୍ଷା ପରାମର୍ଶ',
    'home.preview.tip1': 'ଜବ୍ ତାଲିକାରେ ବାରମ୍ବାର ଥିବା କୌଶଳରୁ ଆରମ୍ଭ କରନ୍ତୁ।',
    'home.preview.tip2': 'ଛାତ୍ର ରିଜ୍ୟୁମେ ଯେତେ ସମ୍ଭବ ଗୋଟିଏ ସ୍ପଷ୍ଟ ପୃଷ୍ଠାରେ ରଖନ୍ତୁ।',
    'home.preview.tip3': 'ସାଧାରଣ କ୍ରିୟା ବଦଳେ ଆପଣ ପ୍ରକୃତରେ କଣ କଲେ ଲେଖନ୍ତୁ।',
    'home.preview.interviewCue': 'ପ୍ରଶ୍ନ ଚାଲୁଛି',
    'home.preview.interviewLine': 'ଆପଣ ଗର୍ବ କରୁଥିବା ଏକ ପ୍ରକଳ୍ପ ବିଷୟରେ କୁହନ୍ତୁ।',
    'home.how.title': 'ଚାରି ଶାନ୍ତ ପାଦ',
    'home.how.lead': 'ମାଗଣା ଖାତାରୁ ସେଭ୍ ଭୂମିକା, ଟେଲର୍ ରିଜ୍ୟୁମେ ଓ ସାକ୍ଷାତକାର ଅଭ୍ୟାସ ପର୍ଯ୍ୟନ୍ତ — ଗୋଟିଏ ସ୍ପଷ୍ଟ ପଥ।',
    'home.how.step4.title': 'ସାକ୍ଷାତକାର ଅଭ୍ୟାସ କରନ୍ତୁ',
    'home.how.step4.desc': 'ସେହି ଚାକିରି ପାଇଁ ଲାଇଭ୍ ଭଏସ୍ କିମ୍ବା ଟେକ୍ସଟ୍ ଅଭ୍ୟାସ କରନ୍ତୁ, ତାପରେ ଲିଖିତ କୋଚିଙ୍ଗ ରିପୋର୍ଟ ଖୋଲନ୍ତୁ।',
    'home.audience.label': 'କିଶୋର ଓ ବୟସ୍କ',
    'home.audience.title': 'ସମାନ ୱର୍କସ୍ପେସ୍, ବୟସ ଅନୁସାରେ।',
    'home.audience.lead':
      'ବୟସ ଥରେ ସେଟ୍ କରନ୍ତୁ। Catalyst ଏହାକୁ କେବଳ ଖୋଜ ଓ ଯୋଗ୍ୟତା ପାଇଁ ବ୍ୟବହାର କରେ — ନିଯୁକ୍ତିଦାତାଙ୍କୁ ବୟସ ଦେଖାଏ ନାହିଁ।',
    'home.audience.teen.title': '୧୮ରୁ କମ୍',
    'home.audience.teen.desc':
      'ଚାକିରି ଓ ଇଣ୍ଟର୍ନସିପ୍ ଖୋଜ ୧୨ ବର୍ଷରୁ ଖୋଲେ। ଫଳାଫଳ ବିଦ୍ୟାଳୟ-ଅନୁକୂଳ ସୁଯୋଗକୁ ପ୍ରାଥମିକତା ଦିଏ, ଏବଂ ଆପଣ ହାଇସ୍କୁଲ୍ ଇଣ୍ଟର୍ନ୍ ରଖିଥିବା କମ୍ପାନୀ ଖୋଜି ନିଜେ କୋଲ୍ଡ-ଇମେଲ୍ କରିପାରିବେ।',
    'home.audience.teen.b1': 'ବିଦ୍ୟାଳୟ-ଅନୁକୂଳ ତାଲିକା ଯେତେବେଳେ ଉପଲବ୍ଧ',
    'home.audience.teen.b2': 'ସାର୍ବଜନୀନ ଯୋଗାଯୋଗ ସଙ୍କେତ ସହ ଆଉଟରିଚ୍ କାର୍ଡ',
    'home.audience.teen.b3': 'ପ୍ରତି ସେଭ୍ ଭୂମିକାରେ ରିଜ୍ୟୁମେ ଓ ସାକ୍ଷାତକାର ଟୁଲ୍',
    'home.audience.adult.title': '୧୮ ଓ ଅଧିକ',
    'home.audience.adult.desc':
      'ପୂର୍ଣ୍ଣ ଚାକିରି ଓ ଇଣ୍ଟର୍ନସିପ୍ ଖୋଜ, ସେଭ୍ ଆବେଦନ, ରିଜ୍ୟୁମେ ଟେଲର୍, ଏବଂ ରଖାଯାଇଥିବା ପ୍ରତି ଭୂମିକାରେ ଲାଇଭ୍ ସାକ୍ଷାତକାର ଅଭ୍ୟାସ।',
    'home.audience.adult.b1': 'ଅନେକ ସାର୍ବଜନୀନ ଉତ୍ସରୁ ମେଳ ଖାଉଥିବା ତାଲିକା',
    'home.audience.adult.b2': 'ପ୍ରତି ଚାକିରି ବିଲ୍ଡର୍, ଇମ୍ପୋର୍ଟ ଓ ଟେଲର୍',
    'home.audience.adult.b3': 'ରିପୋର୍ଟ ସହ ଲାଇଭ୍ କିମ୍ବା ଟେକ୍ସଟ୍ ସାକ୍ଷାତକାର ଅଭ୍ୟାସ',
    'home.trust.label': 'ବିଶ୍ୱାସ ଓ ଗୋପନୀୟତା',
    'home.trust.title': 'ଆମେ କଣ ରଖୁ, ଏବଂ କାହିଁକି।',
    'home.trust.lead': 'ଆଜି ଶିପ୍ ହେଉଥିବା ଉତ୍ପାଦର ସାଧାରଣ ତଥ୍ୟ — କୌଣସି ମାର୍କେଟିଂ ସ୍କୋର୍ କିମ୍ବା ଗଢ଼ା ସମୀକ୍ଷା ନାହିଁ।',
    'home.trust.age.title': 'ବୟସ ବ୍ୟକ୍ତିଗତ ରହେ',
    'home.trust.age.desc':
      'ବୟସ କିମ୍ବା ଜନ୍ମ ତାରିଖ କେବଳ ଖୋଜ ଯୋଗ୍ୟତା ଓ ୧୮ରୁ-କମ୍ ଫଳାଫଳ ଗଢ଼େ। ନିଯୁକ୍ତିଦାତାଙ୍କୁ ଦେଖାଯାଏ ନାହିଁ।',
    'home.trust.data.title': 'ଡ୍ରାଫ୍ଟ ଆପଣଙ୍କ ଖାତାରେ ରହେ',
    'home.trust.data.desc':
      'ସେଭ୍ ଚାକିରି, ରିଜ୍ୟୁମେ ଡ୍ରାଫ୍ଟ ଓ ସାକ୍ଷାତକାର ନୋଟ୍ ଆପଣଙ୍କ ସାଇନ୍-ଇନ୍ ୱର୍କସ୍ପେସରେ ରହେ ଯାହାଫଳରେ ଆପଣ ଫେରିପାରିବେ।',
    'home.trust.inactive.title': 'ଦୀର୍ଘ ନିଷ୍କ୍ରିୟତା ପରେ ଶାନ୍ତ ସଫାଇ',
    'home.trust.inactive.desc':
      'ପ୍ରାୟ ଏକ ମାସ ବିନା ବ୍ୟବହାରରେ Catalyst ପ୍ରଥମେ ସତର୍କ କରେ, ତାପରେ ଷ୍ଟୋର୍ ହୋଇଥିବା ଆପ୍ ଡାଟା ହଟାଏ। ସାଇନ୍-ଇନ୍ ଖାତା ରଖାଯାଏ।',
    'home.trust.ai.title': 'AI ପରିବର୍ତ୍ତନ ପାଇଁ ଆପଣଙ୍କ ସମ୍ମତି',
    'home.trust.ai.desc':
      'ରିଜ୍ୟୁମେ ସମୀକ୍ଷା ପ୍ରଥମେ ପରାମର୍ଶ ଦେଖାଏ। AI ପୁନର୍ଲେଖନ କେବଳ ଆପଣ ଅନୁମୋଦନ ଦେଲେ। ଲାଇଭ୍ ସାକ୍ଷାତକାର ରିପୋର୍ଟ ସେହି ଅଭ୍ୟାସର ସାର।',
    'home.faq.label': 'ପ୍ରଶ୍ନ',
    'home.faq.title': 'ସାଧାରଣ ପ୍ରଶ୍ନ',
    'home.faq.q1': 'Catalyst ମାଗଣା କି?',
    'home.faq.a1': 'ହଁ। ଲାଇଭ୍ ଉତ୍ପାଦ — ସେଭ୍ ଚାକିରି, ରିଜ୍ୟୁମେ ଟୁଲ୍ ଓ ସାକ୍ଷାତକାର ଅଭ୍ୟାସ — ଖାତା ସହ ମାଗଣା।',
    'home.faq.q2': 'ଆରମ୍ଭ ପୂର୍ବରୁ ରିଜ୍ୟୁମେ ଦରକାର କି?',
    'home.faq.a2':
      'ନା। Catalyst ରେ ତିଆରି କରନ୍ତୁ, PDF ଅପଲୋଡ୍ କରନ୍ତୁ, ପାଠ୍ୟ ଲଗାନ୍ତୁ, କିମ୍ବା ବିକଳ୍ପ ଚାଲୁ ଥିଲେ ସମର୍ଥିତ ଲିଙ୍କରୁ ଇମ୍ପୋର୍ଟ କରନ୍ତୁ।',
    'home.faq.q3': 'କେଉଁ ଭାଷା କାମ କରେ?',
    'home.faq.a3':
      'ସାଇଟ୍ UI ଏଗାର ଭାଷାରେ ଉପଲବ୍ଧ। ରିଜ୍ୟୁମେ ଟେଲର୍ ଓ ଲାଇଭ୍ ସାକ୍ଷାତକାର ପ୍ରତି ଆବେଦନର ବାଛିଥିବା ଭାଷା ଅନୁସରଣ କରେ।',
    'home.faq.q4': '୧୮ରୁ କମ୍ ହେଲେ କଣ ଅଲଗା?',
    'home.faq.a4':
      'ଖୋଜ ୧୨ ବର୍ଷରୁ ଖୋଲେ ଏବଂ ବିଦ୍ୟାଳୟ-ଅନୁକୂଳ ଭୂମିକାକୁ ପ୍ରାଥମିକତା ଦିଏ। ହାଇସ୍କୁଲ୍ ଇଣ୍ଟର୍ନ୍ ରଖିଥିବା କମ୍ପାନୀ ଖୋଜି ନିଜେ କୋଲ୍ଡ ଇମେଲ୍ ଡ୍ରାଫ୍ଟ ମଧ୍ୟ କରିପାରିବେ।',
    'home.faq.q5': 'Catalyst ମୋ ପାଇଁ ନିଯୁକ୍ତିଦାତାଙ୍କୁ ଇମେଲ୍ ପଠାଏ କି?',
    'home.faq.a5':
      'ନା। କୋଲ୍ଡ-ଇମେଲ୍ ଡ୍ରାଫ୍ଟ ଆପଣ କପି କରନ୍ତୁ କିମ୍ବା ନିଜ ଇନବକ୍ସରେ ଖୋଲନ୍ତୁ। ସିଧା Gmail ପଠାଇବା ସଂଯୋଗ ସକ୍ଷମ ହେବା ପର୍ଯ୍ୟନ୍ତ ଫିଚର୍ ଫ୍ଲାଗ୍ ପଛରେ ରହେ।',
    'home.faq.q6': 'ସାଇନ୍ ଇନ୍ ପରେ ମୁଁ କେଉଁଠି ଯାଏ?',
    'home.faq.a6': 'ଜବ୍ସ ଡ୍ୟାସବୋର୍ଡକୁ — ସେଭ୍ ଭୂମିକା, ରିଜ୍ୟୁମେ କାମ ଓ ସାକ୍ଷାତକାର ଅଭ୍ୟାସର କେନ୍ଦ୍ର।',
    'home.final.title': 'ଯେତେବେଳେ ଆପଣ ପ୍ରସ୍ତୁତ।',
    'home.final.lead': 'ମାଗଣା ଖାତା ତିଆରି କରନ୍ତୁ, ଗୋଟିଏ ଭୂମିକା ସେଭ୍ କରନ୍ତୁ, ଏବଂ ପ୍ରତି ଆବେଦନ ପଛରେ ଥିବା ରିଜ୍ୟୁମେ ଟୁଲ୍ ଖୋଲନ୍ତୁ।',
    'home.final.cta': 'ମାଗଣା ଖାତା ତିଆରି କରନ୍ତୁ',
    'home.final.secondary': 'ପ୍ରଥମେ ଖୋଲା ଚାକିରି ଦେଖନ୍ତୁ',
  },
  ...homeLandingExtra,
}

/** Merge landing strings into the base translations object (overrides home.title / subtitle). */
export function applyHomeLanding<T extends Record<Language, Record<string, string>>>(base: T): T {
  const next = { ...base } as T
  for (const lang of Object.keys(base) as Language[]) {
    const pack = lang === 'en' ? homeLandingEn : homeLandingByLanguage[lang as Exclude<Language, 'en'>]
    next[lang] = { ...base[lang], ...pack } as T[Language]
  }
  return next
}
