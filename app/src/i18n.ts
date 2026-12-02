// English and Bangla text. `bn` is typed as `Dict`, so TypeScript rejects a missing translation.
// **double asterisks** mark key phrases; the UI renders them in bold.

import { createContext, useContext } from "react";
import type { FactorId, TermKey, XaiFactor } from "./lib/formula.ts";
import type { ItemId, Level } from "./lib/advice.ts";

export type Lang = "en" | "bn";

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";

export function makeFormat(lang: Lang) {
  const loc = (s: string) => (lang === "bn" ? s.replace(/\d/g, (d) => BN_DIGITS[Number(d)]) : s);
  const n = (v: number, d = 0) => loc(v.toFixed(d));
  const list = (xs: string[]) =>
    xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")}${lang === "bn" ? " ও " : " and "}${xs[xs.length - 1]}`;
  return { loc, n, list };
}
export type Fmt = ReturnType<typeof makeFormat>;

export type Dict = {
  app: { title: string; subtitle: string; docTitle: string };
  landing: { kicker: string; quote: string; sub: string; fact: string; factSource: string; start: string; note: string };
  calc: {
    title: string; subtitle: string; examples: string; exHealthy: string; exModerate: string; exHigh: string;
    age: string; years: string; sex: string; male: string; female: string; weight: string; height: string; bmi: string; calculated: string;
    bp: string; sbp: string; dbp: string; bpHint: string; tc: string; optional: string; tcHint: string;
    dm: string; yes: string; no: string; reset: string;
    heroTitle: string; heroText: string; pills: [string, string, string];
  };
  errors: { range: (lo: string, hi: string) => string; bpOrder: string; bmiRange: string; outside: (lo: string, hi: string) => string };
  score: {
    title: string; empty: string; bands: [string, string, string]; bandsShort: [string, string, string]; bandSub: string;
    formula: string; formulaEst: string; constant: string; total: string; button: string; buttonHint: string;
    exact: string; estimate: string; range: (lo: string, hi: string) => string; triageNo: string; triageHigh: string; triageTest: string;
  };
  sugg: {
    back: string; kicker: string; mainly: string; xaiTitle: string; xaiSub: (base: string) => string; average: string; yours: string;
    biggest: string; raises: string; lowers: string; todoTitle: string; healthy: string; adds: (pts: string) => string;
    gain: (target: string, pts: string) => string; invalid: string; emergency: string; basedOn: string;
    heroTitle: string; heroText: string; testTag: string;
  };
  levels: Record<Level, { title: string; text: string }>;
  levelTag: Record<Level, string>;
  factors: Record<XaiFactor, string>;
  terms: Record<TermKey, string>;
  healthyLabels: Record<FactorId, string>;
  items: Record<ItemId, { title: string; action: string }>;
  server: { online: (n: string) => string; offline: string; pillOnline: string; pillOffline: string };
  footer: string;
};

const en: Dict = {
  app: {
    title: "CVD Risk Score",
    subtitle: "Your heart risk score and what to do next.",
    docTitle: "CVD Risk Score · CAIR-CVD-2025",
  },
  landing: {
    kicker: "CAIR-CVD-2025 · Heart risk screening",
    quote: "Your heart beats about 100,000 times a day. Give it one minute back.",
    sub: "Know your numbers. Prevention starts with a simple check.",
    fact: "Cardiovascular diseases are the leading cause of death worldwide.",
    factSource: "World Health Organization",
    start: "Start calculating",
    note: "Takes about a minute · No sign-up · Nothing is stored",
  },
  calc: {
    title: "Your health numbers",
    subtitle: "Enter your details to calculate your score.",
    examples: "Try an example",
    exHealthy: "Healthy",
    exModerate: "Moderate",
    exHigh: "High",
    age: "Age",
    years: "years",
    sex: "Sex",
    male: "Male",
    female: "Female",
    weight: "Weight",
    height: "Height",
    bmi: "BMI",
    calculated: "Your BMI",
    bp: "Blood pressure",
    sbp: "Systolic (upper)",
    dbp: "Diastolic (lower)",
    bpHint: "E.g. 120/80 means systolic 120, diastolic 80",
    tc: "Total cholesterol",
    optional: "Optional",
    tcHint: "From a blood test. Don't know it? Leave it blank: the model will estimate your score.",
    dm: "Do you have diabetes?",
    yes: "Yes",
    no: "No",
    reset: "Reset",
    heroTitle: "Check your heart risk in a minute",
    heroText: "Enter a few details. A trained model estimates your CVD risk score, explains it with XAI and suggests what to do next.",
    pills: ["Trained ML model", "Explainable AI (SHAP)", "Guideline-based advice"],
  },
  errors: {
    range: (lo, hi) => `Enter a value between ${lo} and ${hi}`,
    bpOrder: "Diastolic must be lower than systolic.",
    bmiRange: "Weight and height give an unlikely BMI. Please check them.",
    outside: (lo, hi) => `Outside the model's training range (${lo}–${hi}); the estimate is less certain.`,
  },
  score: {
    title: "Your CVD risk score",
    empty: "Fill in your details to see your score.",
    bands: ["Low risk", "Moderate risk", "High risk"],
    bandsShort: ["Low", "Moderate", "High"],
    bandSub: "Compared with people in the CAIR-CVD-2025 study",
    formula: "How it's calculated",
    formulaEst: "How it's estimated",
    constant: "Constant",
    total: "Score",
    button: "Get suggestions",
    buttonHint: "Fill in your details first.",
    exact: "Exact score · cholesterol measured",
    estimate: "Estimated without cholesterol",
    range: (lo, hi) => `90% range ${lo}–${hi}`,
    triageNo: "No cholesterol test needed: High risk is ruled out.",
    triageHigh: "High risk even without a cholesterol test.",
    triageTest: "Cholesterol test recommended: your range crosses the High-risk line.",
  },
  sugg: {
    back: "Back to calculator",
    kicker: "Our suggestion",
    mainly: "Mainly because of",
    xaiTitle: "What drives your score",
    xaiSub: (base) => `Explainable AI (SHAP): how much each factor moves your score away from the study average (${base}).`,
    average: "Study average",
    yours: "Your score",
    biggest: "Biggest factor",
    raises: "Raises score",
    lowers: "Lowers score",
    todoTitle: "What to do",
    healthy: "In a healthy range",
    adds: (pts) => `adds ${pts}`,
    gain: (target, pts) => `Reaching ${target} lowers your score by ${pts}`,
    invalid: "Some values are missing or invalid. Go back and fill in your details.",
    emergency: "Chest pain, breathlessness or sudden weakness? Call 999 now.",
    basedOn: "Based on",
    heroTitle: "Your personal suggestions",
    heroText: "Based on your details, the trained model and medical guidelines.",
    testTag: "Test",
  },
  levels: {
    0: { title: "Keep up your healthy habits", text: "Your values are in a healthy range. **Check them once a year.**" },
    1: { title: "Change your lifestyle", text: "Nothing urgent, but some values raise your score. **Small changes can bring it down.**" },
    2: { title: "Consult a doctor", text: "Some values need a **doctor's attention**. This is not a diagnosis." },
    3: { title: "See a doctor today", text: "Your blood pressure is in a **dangerous range**." },
  },
  levelTag: { 0: "Healthy", 1: "Lifestyle", 2: "Doctor", 3: "Urgent" },
  factors: { age: "Age", sex: "Sex", body: "Weight & height", bmi: "BMI", sbp: "Systolic BP", dbp: "Diastolic BP", dm: "Diabetes", tc: "Cholesterol" },
  terms: {
    age: "Age", sex: "Sex (male = 1)", weight: "Weight", height_cm: "Height", bmi: "BMI",
    sbp: "Systolic BP", dbp: "Diastolic BP", dm: "Diabetes", tc: "Cholesterol",
  },
  healthyLabels: { bmi: "BMI", tc: "Cholesterol", sbp: "Blood pressure", dm: "No diabetes" },
  items: {
    sbpSevere: {
      title: "Very high blood pressure",
      action: "Rest 5 minutes and measure again. If it stays at 180/110 or above, **see a doctor today**.",
    },
    sbpHigh: { title: "High blood pressure", action: "**See a doctor** to confirm it. Keep salt under **1 teaspoon a day**." },
    sbpRaised: { title: "Blood pressure slightly high", action: "**Cut down on salt** and **walk 30 minutes** a day." },
    tcHigh: { title: "High cholesterol", action: "**See a doctor** for a full lipid test. Avoid ghee, fried food and fatty meat." },
    tcBorderline: { title: "Cholesterol borderline high", action: "**Eat less fried and fatty food**; choose fish, vegetables and lentils." },
    tcTest: {
      title: "Get a cholesterol test",
      action: "Your estimate is close to the High-risk line. **A cholesterol test** (lipid profile) will give your exact score.",
    },
    dm: { title: "Diabetes", action: "**Keep regular doctor check-ups** and take your medicine as prescribed." },
    bmiObeseHigh: { title: "Obesity (high risk)", action: "**Ask a doctor** about a safe weight-loss plan." },
    bmiObese: { title: "Obesity", action: "**Lose 5–10% of your weight**: smaller rice portions, no sugary drinks, daily walks." },
    bmiOver: { title: "Overweight", action: "**Lose a few kilos**: smaller rice portions, fewer sweets, daily walks." },
    bmiUnder: { title: "Underweight", action: "Eat **regular, balanced meals** with enough protein." },
    combined: { title: "Several factors together", action: "Your combined score is high. **Ask a doctor** to check your overall heart risk." },
  },
  server: {
    online: (n) => `Score computed by the server: the thesis models (trained on ${n} patients).`,
    offline: "Server not reachable: the same models run in your browser.",
    pillOnline: "Server model",
    pillOffline: "In-browser",
  },
  footer:
    "Research prototype built on models trained on the CAIR-CVD-2025 dataset. It does not consider smoking and is not a diagnosis.",
};

const bn: Dict = {
  app: {
    title: "হৃদ্‌রোগ ঝুঁকি স্কোর",
    subtitle: "আপনার হৃদ্‌ঝুঁকি স্কোর ও করণীয়।",
    docTitle: "হৃদ্‌রোগ ঝুঁকি স্কোর · CAIR-CVD-2025",
  },
  landing: {
    kicker: "CAIR-CVD-2025 · হৃদ্‌ঝুঁকি স্ক্রিনিং",
    quote: "আপনার হৃদ্‌যন্ত্র দিনে প্রায় এক লাখ বার স্পন্দিত হয়। তাকে মাত্র এক মিনিট ফিরিয়ে দিন।",
    sub: "নিজের স্বাস্থ্য-তথ্য জানুন। প্রতিরোধ শুরু হয় একটি সহজ পরীক্ষা দিয়ে।",
    fact: "হৃদ্‌রোগ ও রক্তনালির রোগ বিশ্বজুড়ে মৃত্যুর প্রধান কারণ।",
    factSource: "বিশ্ব স্বাস্থ্য সংস্থা",
    start: "হিসাব শুরু করুন",
    note: "প্রায় এক মিনিট লাগে · নিবন্ধন লাগে না · কিছুই সংরক্ষণ করা হয় না",
  },
  calc: {
    title: "আপনার স্বাস্থ্য তথ্য",
    subtitle: "স্কোর জানতে আপনার তথ্য দিন।",
    examples: "উদাহরণ দেখুন",
    exHealthy: "সুস্থ",
    exModerate: "মাঝারি",
    exHigh: "উচ্চ",
    age: "বয়স",
    years: "বছর",
    sex: "লিঙ্গ",
    male: "পুরুষ",
    female: "নারী",
    weight: "ওজন",
    height: "উচ্চতা",
    bmi: "বিএমআই",
    calculated: "আপনার বিএমআই",
    bp: "রক্তচাপ",
    sbp: "সিস্টোলিক (উপরের)",
    dbp: "ডায়াস্টোলিক (নিচের)",
    bpHint: "যেমন ১২০/৮০ মানে সিস্টোলিক ১২০, ডায়াস্টোলিক ৮০",
    tc: "মোট কোলেস্টেরল",
    optional: "ঐচ্ছিক",
    tcHint: "রক্ত পরীক্ষা থেকে। জানা না থাকলে ফাঁকা রাখুন: মডেল আপনার স্কোর অনুমান করবে।",
    dm: "আপনার কি ডায়াবেটিস আছে?",
    yes: "হ্যাঁ",
    no: "না",
    reset: "মুছুন",
    heroTitle: "এক মিনিটে জানুন আপনার হৃদ্‌ঝুঁকি",
    heroText: "কয়েকটি তথ্য দিন। প্রশিক্ষিত মডেল আপনার হৃদ্‌রোগ ঝুঁকি স্কোর হিসাব করবে, এক্সএআই দিয়ে ব্যাখ্যা করবে এবং করণীয় জানাবে।",
    pills: ["প্রশিক্ষিত এমএল মডেল", "ব্যাখ্যাযোগ্য এআই (SHAP)", "নির্দেশিকাভিত্তিক পরামর্শ"],
  },
  errors: {
    range: (lo, hi) => `${lo} থেকে ${hi}-এর মধ্যে লিখুন`,
    bpOrder: "ডায়াস্টোলিক অবশ্যই সিস্টোলিকের চেয়ে কম হবে।",
    bmiRange: "ওজন ও উচ্চতা থেকে অস্বাভাবিক বিএমআই আসছে। আবার দেখুন।",
    outside: (lo, hi) => `মডেলের প্রশিক্ষণ-সীমার (${lo}–${hi}) বাইরে; অনুমান কম নির্ভরযোগ্য।`,
  },
  score: {
    title: "আপনার হৃদ্‌রোগ ঝুঁকি স্কোর",
    empty: "স্কোর দেখতে আপনার তথ্য দিন।",
    bands: ["কম ঝুঁকি", "মাঝারি ঝুঁকি", "উচ্চ ঝুঁকি"],
    bandsShort: ["কম", "মাঝারি", "উচ্চ"],
    bandSub: "CAIR-CVD-2025 গবেষণার মানুষের তুলনায়",
    formula: "যেভাবে হিসাব করা হয়",
    formulaEst: "যেভাবে অনুমান করা হয়",
    constant: "ধ্রুবক",
    total: "স্কোর",
    button: "পরামর্শ দেখুন",
    buttonHint: "আগে আপনার তথ্য দিন।",
    exact: "সঠিক স্কোর · কোলেস্টেরল মাপা হয়েছে",
    estimate: "কোলেস্টেরল ছাড়া অনুমান",
    range: (lo, hi) => `৯০% সীমা ${lo}–${hi}`,
    triageNo: "কোলেস্টেরল পরীক্ষা লাগবে না: উচ্চ ঝুঁকি নেই।",
    triageHigh: "কোলেস্টেরল পরীক্ষা ছাড়াই উচ্চ ঝুঁকি নিশ্চিত।",
    triageTest: "কোলেস্টেরল পরীক্ষা করুন: আপনার সীমা উচ্চ-ঝুঁকির রেখা পার হচ্ছে।",
  },
  sugg: {
    back: "ক্যালকুলেটরে ফিরুন",
    kicker: "আমাদের পরামর্শ",
    mainly: "প্রধান কারণ",
    xaiTitle: "কী আপনার স্কোর নির্ধারণ করছে",
    xaiSub: (base) => `ব্যাখ্যাযোগ্য এআই (SHAP): গবেষণার গড় স্কোর (${base}) থেকে প্রতিটি বিষয় আপনার স্কোর কতটা সরিয়েছে।`,
    average: "গবেষণার গড়",
    yours: "আপনার স্কোর",
    biggest: "সবচেয়ে বড় কারণ",
    raises: "স্কোর বাড়ায়",
    lowers: "স্কোর কমায়",
    todoTitle: "করণীয়",
    healthy: "স্বাস্থ্যকর সীমায়",
    adds: (pts) => `যোগ করে ${pts}`,
    gain: (target, pts) => `${target} হলে স্কোর ${pts} কমবে`,
    invalid: "কিছু তথ্য নেই বা ভুল। ফিরে গিয়ে আপনার তথ্য দিন।",
    emergency: "বুকে ব্যথা, শ্বাসকষ্ট বা হঠাৎ দুর্বলতা? এখনই ৯৯৯-এ কল করুন।",
    basedOn: "ভিত্তি",
    heroTitle: "আপনার জন্য পরামর্শ",
    heroText: "আপনার তথ্য, প্রশিক্ষিত মডেল ও চিকিৎসা নির্দেশিকার ভিত্তিতে।",
    testTag: "পরীক্ষা",
  },
  levels: {
    0: { title: "ভালো অভ্যাস চালিয়ে যান", text: "আপনার তথ্যগুলো স্বাস্থ্যকর সীমায় আছে। **বছরে একবার পরীক্ষা করান।**" },
    1: { title: "জীবনযাত্রায় পরিবর্তন আনুন", text: "জরুরি কিছু নেই, তবে কিছু তথ্য আপনার স্কোর বাড়াচ্ছে। **ছোট পরিবর্তনেই স্কোর কমতে পারে।**" },
    2: { title: "ডাক্তারের পরামর্শ নিন", text: "কিছু তথ্যে **ডাক্তারের মনোযোগ** প্রয়োজন। এটি রোগ নির্ণয় নয়।" },
    3: { title: "আজই ডাক্তার দেখান", text: "আপনার রক্তচাপ **বিপজ্জনক মাত্রায়** আছে।" },
  },
  levelTag: { 0: "সুস্থ", 1: "জীবনযাত্রা", 2: "ডাক্তার", 3: "জরুরি" },
  factors: {
    age: "বয়স", sex: "লিঙ্গ", body: "ওজন ও উচ্চতা", bmi: "বিএমআই", sbp: "সিস্টোলিক রক্তচাপ", dbp: "ডায়াস্টোলিক রক্তচাপ",
    dm: "ডায়াবেটিস", tc: "কোলেস্টেরল",
  },
  terms: {
    age: "বয়স", sex: "লিঙ্গ (পুরুষ = ১)", weight: "ওজন", height_cm: "উচ্চতা", bmi: "বিএমআই",
    sbp: "সিস্টোলিক রক্তচাপ", dbp: "ডায়াস্টোলিক রক্তচাপ", dm: "ডায়াবেটিস", tc: "কোলেস্টেরল",
  },
  healthyLabels: { bmi: "বিএমআই", tc: "কোলেস্টেরল", sbp: "রক্তচাপ", dm: "ডায়াবেটিস নেই" },
  items: {
    sbpSevere: { title: "অত্যন্ত উচ্চ রক্তচাপ", action: "৫ মিনিট বিশ্রাম নিয়ে আবার মাপুন। ১৮০/১১০ বা বেশি থাকলে **আজই ডাক্তার দেখান**।" },
    sbpHigh: { title: "উচ্চ রক্তচাপ", action: "নিশ্চিত হতে **ডাক্তার দেখান**। দিনে **এক চা-চামচের কম** লবণ খান।" },
    sbpRaised: { title: "রক্তচাপ কিছুটা বেশি", action: "**লবণ কমান** এবং প্রতিদিন **৩০ মিনিট হাঁটুন**।" },
    tcHigh: { title: "উচ্চ কোলেস্টেরল", action: "সম্পূর্ণ লিপিড পরীক্ষার জন্য **ডাক্তার দেখান**। ঘি, ভাজাপোড়া ও চর্বিযুক্ত মাংস এড়িয়ে চলুন।" },
    tcBorderline: { title: "কোলেস্টেরল সীমারেখায় বেশি", action: "**ভাজাপোড়া ও চর্বিযুক্ত খাবার কমান**; মাছ, সবজি ও ডাল বেশি খান।" },
    tcTest: {
      title: "কোলেস্টেরল পরীক্ষা করান",
      action: "আপনার অনুমিত স্কোর উচ্চ-ঝুঁকির রেখার কাছাকাছি। **কোলেস্টেরল পরীক্ষা** (লিপিড প্রোফাইল) করলে সঠিক স্কোর জানা যাবে।",
    },
    dm: { title: "ডায়াবেটিস", action: "**নিয়মিত ডাক্তারের চেকআপে যান** এবং নির্দেশমতো ওষুধ খান।" },
    bmiObeseHigh: { title: "স্থূলতা (উচ্চ ঝুঁকি)", action: "নিরাপদে ওজন কমানোর পরিকল্পনার জন্য **ডাক্তারের পরামর্শ নিন**।" },
    bmiObese: { title: "স্থূলতা", action: "**ওজনের ৫–১০% কমান**: ভাত কম, চিনিযুক্ত পানীয় বাদ, প্রতিদিন হাঁটা।" },
    bmiOver: { title: "অতিরিক্ত ওজন", action: "**কয়েক কেজি ওজন কমান**: ভাত কম, মিষ্টি কম, প্রতিদিন হাঁটা।" },
    bmiUnder: { title: "ওজন কম", action: "পর্যাপ্ত প্রোটিনসহ **নিয়মিত সুষম খাবার** খান।" },
    combined: { title: "একসাথে একাধিক কারণ", action: "আপনার সম্মিলিত স্কোর বেশি। সামগ্রিক হৃদ্‌ঝুঁকি যাচাইয়ে **ডাক্তারের পরামর্শ নিন**।" },
  },
  server: {
    online: (n) => `স্কোর হিসাব করছে সার্ভার: থিসিসের প্রশিক্ষিত মডেল (${n} জন রোগীর ডেটা)।`,
    offline: "সার্ভারে সংযোগ নেই: একই মডেল আপনার ব্রাউজারে চলছে।",
    pillOnline: "সার্ভার মডেল",
    pillOffline: "ব্রাউজারে",
  },
  footer:
    "CAIR-CVD-2025 ডেটাসেটে প্রশিক্ষিত মডেলের ভিত্তিতে তৈরি গবেষণা প্রোটোটাইপ। এতে ধূমপান ধরা হয় না এবং এটি রোগ নির্ণয় নয়।",
};

export const DICTS: Record<Lang, Dict> = { en, bn };

export type I18n = { lang: Lang; t: Dict; fmt: Fmt };
export const I18nContext = createContext<I18n>({ lang: "en", t: en, fmt: makeFormat("en") });
export const useI18n = () => useContext(I18nContext);
