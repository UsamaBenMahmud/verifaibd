export type DatasetInfo = {
  id: string;
  name: string;
  nameBn: string;
  icon: string;
  badge: string;
  badgeBn: string;
  badgeCls: string;
  real: number;
  fake: number;
  total: number;
  features: { en: string; bn: string }[];
};

export const DATASETS: DatasetInfo[] = [
  {
    id: "ffpp",
    name: "FaceForensics++",
    nameBn: "ফেসফরেনসিকস++",
    icon: "📊",
    badge: "Most Used Benchmark",
    badgeBn: "সর্বাধিক ব্যবহৃত বেঞ্চমার্ক",
    badgeCls: "border-cyan/40 text-cyan bg-cyan/10",
    real: 1000,
    fake: 4000,
    total: 5000,
    features: [
      { en: "4 manipulation methods: Deepfakes, Face2Face, FaceSwap, NeuralTextures", bn: "৪টি ম্যানিপুলেশন পদ্ধতি: Deepfakes, Face2Face, FaceSwap, NeuralTextures" },
      { en: "~500,000+ frames", bn: "প্রায় ৫,০০,০০০+ ফ্রেম" },
      { en: "Resolution: 480p to 1080p", bn: "রেজোলিউশন: ৪৮০p থেকে ১০৮০p" },
    ],
  },
  {
    id: "celebdf",
    name: "Celeb-DF v2",
    nameBn: "সেলেব-ডিএফ v2",
    icon: "🎭",
    badge: "Celebrity Dataset",
    badgeBn: "সেলিব্রিটি ডেটাসেট",
    badgeCls: "border-violet/40 text-violet bg-violet/10",
    real: 590,
    fake: 5639,
    total: 6229,
    features: [
      { en: "59 celebrities, high-quality synthesis", bn: "৫৯ জন সেলিব্রিটি, উচ্চমানের সিনথেসিস" },
      { en: "~2 hours of combined footage", bn: "প্রায় ২ ঘণ্টার সম্মিলিত ফুটেজ" },
      { en: "Designed to be harder than FF++", bn: "FF++ এর চেয়ে কঠিনভাবে ডিজাইন করা" },
    ],
  },
  {
    id: "dfdc",
    name: "DFDC",
    nameBn: "ডিএফডিসি",
    icon: "🏆",
    badge: "Largest Dataset",
    badgeBn: "সবচেয়ে বড় ডেটাসেট",
    badgeCls: "border-warning/40 text-warning bg-warning/10",
    real: 23654,
    fake: 104500,
    total: 128154,
    features: [
      { en: "Organized by Facebook AI (Meta)", bn: "ফেসবুক AI (মেটা) আয়োজিত" },
      { en: "2,265 participating teams", bn: "২,২৬৫টি অংশগ্রহণকারী দল" },
      { en: "$1,000,000 prize pool", bn: "১০,০০,০০০ ডলার পুরস্কার" },
    ],
  },
  {
    id: "dfd",
    name: "DFD (Google/Jigsaw)",
    nameBn: "ডিএফডি (গুগল/জিগস)",
    icon: "🌐",
    badge: "Google Dataset",
    badgeBn: "গুগল ডেটাসেট",
    badgeCls: "border-safe/40 text-safe bg-safe/10",
    real: 363,
    fake: 2705,
    total: 3068,
    features: [
      { en: "28 consented actors, 16 scenes each", bn: "২৮ জন সম্মত অভিনেতা, প্রত্যেকে ১৬টি দৃশ্য" },
      { en: "Partner: Google & Jigsaw", bn: "অংশীদার: গুগল ও জিগস" },
      { en: "Controlled, ethically-sourced footage", bn: "নিয়ন্ত্রিত, নৈতিকভাবে সংগৃহীত ফুটেজ" },
    ],
  },
];

export const COMBINED_STATS = {
  totalVideos: "142,451+",
  totalFake: "116,844+",
  countries: "50+",
  hours: "1,000+",
};
