import { z } from "zod";
import type { ChatToolCategory, ChatToolStatus } from "./types";

export interface ChatToolDefinition<TInput extends z.ZodTypeAny = z.ZodTypeAny> {
  id: string;
  name: string;
  category: ChatToolCategory;
  status: ChatToolStatus;
  creditRule: string;
  title: { en: string; bn: string };
  description: { en: string; bn: string };
  inputSchema: TInput;
}

export const CHAT_TOOL_REGISTRY: readonly ChatToolDefinition[] = [
  {
    id: "open_video_deepfake_uploader",
    name: "open_video_deepfake_uploader",
    category: "video_detection",
    status: "active",
    creditRule: "Task-based (pricingEngine preview)",
    title: { en: "Video Deepfake Check", bn: "ভিডিও ডিপফেক যাচাই" },
    description: {
      en: "Opens the in-chat video uploader and runs VerifAI's Hugging Face detector (aahsann/verifai-deepfake-detector).",
      bn: "চ্যাটের ভেতরে ভিডিও আপলোড চালু করে VerifAI-এর Hugging Face মডেল দিয়ে যাচাই করে।",
    },
    inputSchema: z.object({}).strict(),
  },
  {
    id: "check_model_status",
    name: "check_model_status",
    category: "system_status",
    status: "active",
    creditRule: "Ordinary message (2 credits / 10 msgs)",
    title: { en: "HF Model Status", bn: "HF মডেল স্ট্যাটাস" },
    description: {
      en: "Checks live availability of the Hugging Face Space (online, waking, or offline).",
      bn: "Hugging Face Space-এর বর্তমান অবস্থা (অনলাইন/ওয়াকিং/অফলাইন) পরীক্ষা করে।",
    },
    inputSchema: z.object({}).strict(),
  },
  {
    id: "quote_video_analysis",
    name: "quote_video_analysis",
    category: "pricing",
    status: "active",
    creditRule: "Ordinary message (2 credits / 10 msgs)",
    title: { en: "Task Credit Quote", bn: "ভিডিও ক্রেডিট হিসাব" },
    description: {
      en: "Estimates task-based credits using VerifAI's pricingEngine rules for video resolution and duration.",
      bn: "ভিডিওর রেজোলিউশন ও দৈর্ঘ্য অনুযায়ী সম্ভাব্য ক্রেডিট খরচ হিসাব করে।",
    },
    inputSchema: z
      .object({
        width: z.number().int().min(1).max(10000),
        height: z.number().int().min(1).max(10000),
        seconds: z.number().positive().max(3600),
      })
      .strict(),
  },
  {
    id: "website_navigation_helper",
    name: "website_navigation_helper",
    category: "website_ops",
    status: "active",
    creditRule: "Ordinary message (2 credits / 10 msgs)",
    title: { en: "Website Navigation", bn: "ওয়েবসাইট নেভিগেশন" },
    description: {
      en: "Links directly to VerifAI pages such as /analyze, /pricing, /model, /trust, and /developers.",
      bn: "VerifAI-এর বিভিন্ন পেজ (/analyze, /pricing, /model, /trust)-এর লিংক দেয়।",
    },
    inputSchema: z.object({ topic: z.string().max(80) }).strict(),
  },
  {
    id: "analyze_image_forensics",
    name: "analyze_image_forensics",
    category: "image_forensics",
    status: "active",
    creditRule: "Task-based preview (0 credits deducted in demo)",
    title: { en: "In-Chat Image Forensics", bn: "চ্যাট ইমেজ ফরেনসিক্স" },
    description: {
      en: "Opens the in-chat image forensics uploader (JPEG, PNG, WebP) backed by VerifAI's unified Space model, metadata checks, and spatial variance heatmap.",
      bn: "চ্যাটের ভেতরে JPEG, PNG ও WebP ছবির জন্য ইমেজ ফরেনসিক্স, মেটাডেটা যাচাই এবং হিটম্যাপ বিশ্লেষণ চালু করে।",
    },
    inputSchema: z.object({}).strict(),
  },
  {
    id: "website_account_operations",
    name: "website_account_operations",
    category: "website_ops",
    status: "planned",
    creditRule: "Planned (requires Lovable Cloud DB auth)",
    title: { en: "Account & Receipt Ops", bn: "অ্যাকাউন্ট ও রিসিপ্ট" },
    description: {
      en: "Planned tool for live credit balance, signed receipt lookup, and account operations once DB auth is connected.",
      bn: "ডেটাবেস অথেনটিকেশন যুক্ত হলে লাইভ ব্যালেন্স ও রিসিপ্ট দেখাবে (পরিকল্পিত)।",
    },
    inputSchema: z.object({}).strict(),
  },
];

export function getChatTool(id: string): ChatToolDefinition | undefined {
  return CHAT_TOOL_REGISTRY.find((t) => t.id === id);
}
