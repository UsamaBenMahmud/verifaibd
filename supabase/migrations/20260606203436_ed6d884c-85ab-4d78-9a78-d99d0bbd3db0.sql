CREATE TABLE public.community_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  username_anon text NOT NULL,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 500),
  tags text[] NOT NULL DEFAULT '{}',
  support_count int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.community_posts TO anon, authenticated;
GRANT UPDATE (support_count) ON public.community_posts TO anon, authenticated;
GRANT ALL ON public.community_posts TO service_role;

ALTER TABLE public.community_posts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "anyone can read posts"
  ON public.community_posts FOR SELECT
  USING (true);

CREATE POLICY "anyone can create posts"
  ON public.community_posts FOR INSERT
  WITH CHECK (
    char_length(body) BETWEEN 1 AND 500
    AND (array_length(tags, 1) IS NULL OR array_length(tags, 1) <= 8)
  );

CREATE POLICY "anyone can increment support"
  ON public.community_posts FOR UPDATE
  USING (true)
  WITH CHECK (true);

-- Seed posts
INSERT INTO public.community_posts (username_anon, body, tags, support_count, created_at) VALUES
  ('User_BD_7823', 'আমার বসের ভয়েস ক্লোন করে হোয়াটসঅ্যাপে অডিও পাঠানো হয়েছিল এবং আমাদের অফিস অ্যাকাউন্ট থেকে ৳২,৪০,০০০ ট্রান্সফার করা হয়। কিভাবে রিপোর্ট করব? (My boss''s voice was cloned via WhatsApp audio and ৳2,40,000 was transferred from our office account. How do I report this?)', ARRAY['VoiceClone','FinancialFraud'], 47, now() - interval '3 hours'),
  ('User_BD_4421', 'A fake video of a local politician was going viral before the union election. I submitted it to VerifAI — it got 8/100 trust score = DEEPFAKE. Shared the result but people still believe the fake. We need media literacy in schools.', ARRAY['Bangladesh','PoliticalDeepfake','Detection'], 89, now() - interval '1 day'),
  ('User_BD_9102', 'My sister''s face was used in a synthetic intimate video. We reported to Cyber Crime Unit at 02-9512382. They were responsive and helpful. Advice: save everything — screenshots, URLs, timestamps — before reporting. The Pornography Control Act 2012 Section 8 applies directly.', ARRAY['NCII','CyberLaw'], 134, now() - interval '2 days'),
  ('User_BD_3367', 'As a journalist at a national daily, I now run every received video through VerifAI before publishing. Last month it saved us from publishing a fabricated BNP rally clip that had already spread on Telegram. The 6-second verdict is genuinely fast enough for breaking news.', ARRAY['Awareness','Detection'], 62, now() - interval '3 days'),
  ('User_BD_5514', 'Can VerifAI detect AI-generated audio ONLY — no face, just cloned voice? This is critical for the wave of financial fraud via phone/WhatsApp in Bangladesh. Bank customers are being tricked by AI voices of their relatives.', ARRAY['VoiceClone','FinancialFraud'], 38, now() - interval '4 days'),
  ('User_BD_8891', 'Sharing this for everyone: Bangladesh Cyber Security Act 2023, Section 25 and 29 directly criminalize AI-generated false content including deepfakes. Penalty: up to 7 years + BDT 25 lakh fine. Screenshot this and share it with your community.', ARRAY['CyberLaw','Bangladesh','Awareness'], 201, now() - interval '5 days');