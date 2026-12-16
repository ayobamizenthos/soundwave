export type AlertStatus = "Pending" | "Verified";
export type ReportStatus = "Under Review" | "Closed";
export type Priority = "Low" | "Medium" | "High" | "Critical";

export interface AlertRecord {
  id: string;
  type: string;
  priority: Priority;
  location: string;
  time: string;
  status: AlertStatus;
  photo: string;
}

export interface ReportRecord {
  reference: string;
  type: string;
  location: string;
  priority: Priority;
  date: string;
  submittedAt: number;
  description: string;
  status: ReportStatus;
  photos: string[];
  voices: VoiceClip[];
  voice?: VoiceClip | null;
}

export interface VoiceClip {
  url: string;
  duration: number;
}

export interface ActivityRecord {
  id: string;
  message: string;
  time: string;
  icon: string;
}

export const alertPhotos = ["/assets/alert-1.webp", "/assets/alert-2.webp"];

export const seedAlerts: AlertRecord[] = [
  {
    id: "SW-1052",
    type: "Elevated Temperature Screening",
    priority: "High",
    location: "Terminal 2 · Screening Zone A",
    time: "1:42 AM, 07-19-25",
    status: "Pending",
    photo: alertPhotos[0],
  },
  {
    id: "SW-1053",
    type: "Elevated Temperature Screening",
    priority: "Medium",
    location: "Terminal 2 · Screening Zone A",
    time: "1:42 AM, 07-19-25",
    status: "Pending",
    photo: alertPhotos[1],
  },
  {
    id: "SW-1054",
    type: "Unusual Illness Observation",
    priority: "High",
    location: "Terminal 2 · Screening Zone A",
    time: "1:42 AM, 07-19-25",
    status: "Verified",
    photo: alertPhotos[0],
  },
  {
    id: "SW-1055",
    type: "Suspected Infectious Disease Concern",
    priority: "Critical",
    location: "Terminal 1 · Arrivals Hall",
    time: "12:58 AM, 07-19-25",
    status: "Verified",
    photo: alertPhotos[1],
  },
  {
    id: "SW-1056",
    type: "Screening Compliance Concern",
    priority: "Medium",
    location: "Terminal 2 · Departures",
    time: "11:20 PM, 07-18-25",
    status: "Verified",
    photo: alertPhotos[0],
  },
];

export const seedReports: ReportRecord[] = [
  {
    reference: "SW-1056",
    type: "Suspected Infectious Disease Concern",
    location: "Terminal 2 · Screening Zone A",
    priority: "High",
    date: "26 November 2026 · 11:42 AM",
    submittedAt: 0,
    description:
      "An individual was observed displaying signs of illness within the screening area. The concern was documented and submitted for further assessment.",
    status: "Under Review",
    photos: ["/reports/sw-1056-1.jpg", "/reports/sw-1056-2.jpg", "/reports/sw-1056-3.jpg"],
    voices: [
      { url: "/audio/sw-1056-voice-1.mp3", duration: 39.36 },
      { url: "/audio/sw-1056-voice-2.mp3", duration: 25.1 },
    ],
  },
  {
    reference: "SW-1055",
    type: "Elevated Temperature Screening",
    location: "Terminal 2 · Screening Zone A",
    priority: "High",
    date: "Yesterday · 10:16 am",
    submittedAt: 0,
    description: "Passenger recorded an elevated temperature during screening.",
    status: "Closed",
    photos: ["/reports/sw-1055-1.jpg", "/reports/sw-1055-2.jpg", "/reports/sw-1055-3.jpg"],
    voices: [
      { url: "/audio/sw-1055-voice-1.mp3", duration: 31.03 },
      { url: "/audio/sw-1055-voice-2.mp3", duration: 22.06 },
    ],
  },
  {
    reference: "SW-1054",
    type: "Elevated Temperature Screening",
    location: "Terminal 2 · Screening Zone A",
    priority: "Medium",
    date: "Yesterday · 10:16 am",
    submittedAt: 0,
    description: "Follow-up screening completed and cleared by the health team.",
    status: "Closed",
    photos: ["/reports/sw-1054-1.jpg", "/reports/sw-1054-2.jpg", "/reports/sw-1054-3.jpg"],
    voices: [
      { url: "/audio/sw-1054-voice-1.mp3", duration: 23.09 },
      { url: "/audio/sw-1054-voice-2.mp3", duration: 17.23 },
    ],
  },
  {
    reference: "SW-1053",
    type: "Elevated Temperature Screening",
    location: "Terminal 2 · Screening Zone A",
    priority: "Medium",
    date: "Yesterday · 10:16 am",
    submittedAt: 0,
    description: "Repeat temperature check returned normal readings.",
    status: "Closed",
    photos: ["/reports/sw-1053-1.jpg", "/reports/sw-1053-2.jpg", "/reports/sw-1053-3.jpg"],
    voices: [
      { url: "/audio/sw-1053-voice-1.mp3", duration: 26.3 },
      { url: "/audio/sw-1053-voice-2.mp3", duration: 20.06 },
    ],
  },
];

export const seedActivity: ActivityRecord[] = [
  {
    id: "act-1",
    message: "A new screening alert requires your verification.",
    time: "Today, 2:30am",
    icon: "/assets/fill-3af5c5588b1e1228564e869a00c93a7d3114202f.png",
  },
  {
    id: "act-2",
    message: "Screening Zone Follow-up has been assigned to you.",
    time: "Today, 10:00am",
    icon: "/assets/fill-70e5e2d83169504499887d1c54aeb39e3628b6f3.png",
  },
  {
    id: "act-3",
    message: "A new intelligence alert has been received. Verification is required.",
    time: "Today, 2:30am",
    icon: "/assets/fill-782b30abde3e580340808df2ad73a1df1d8acce8.png",
  },
  {
    id: "act-4",
    message: "Your supervisor has added an instruction to an active incident.",
    time: "24-11-26, 10:00am",
    icon: "/assets/fill-70e5e2d83169504499887d1c54aeb39e3628b6f3.png",
  },
  {
    id: "act-5",
    message: "A new screening alert requires your verification.",
    time: "Today, 2:30am",
    icon: "/assets/fill-3af5c5588b1e1228564e869a00c93a7d3114202f.png",
  },
  {
    id: "act-6",
    message: "A new intelligence alert has been received. Verification is required.",
    time: "Today, 2:30am",
    icon: "/assets/fill-782b30abde3e580340808df2ad73a1df1d8acce8.png",
  },
  {
    id: "act-7",
    message: "A new intelligence alert has been received. Verification is required.",
    time: "Today, 2:30am",
    icon: "/assets/fill-782b30abde3e580340808df2ad73a1df1d8acce8.png",
  },
  {
    id: "act-8",
    message: "Your supervisor has added an instruction to an active incident.",
    time: "24-11-26, 10:00am",
    icon: "/assets/fill-70e5e2d83169504499887d1c54aeb39e3628b6f3.png",
  },
  {
    id: "act-9",
    message: "Your supervisor has added an instruction to an active incident.",
    time: "24-11-26, 10:00am",
    icon: "/assets/fill-70e5e2d83169504499887d1c54aeb39e3628b6f3.png",
  },
];

export const airportOptions = [
  {
    name: "Murtala Muhammed International Airport, Lagos",
    short: "MMIA Lagos",
    terminals: ["Terminal 1 · International", "Terminal 2 · Domestic", "General Aviation Terminal"],
  },
  {
    name: "Nnamdi Azikiwe International Airport, Abuja",
    short: "NAIA Abuja",
    terminals: ["Terminal A · International", "Terminal B · Domestic", "Terminal C · Domestic"],
  },
  {
    name: "Port Harcourt International Airport, Omagwa",
    short: "PHIA Port Harcourt",
    terminals: ["International Terminal", "Domestic Terminal"],
  },
  {
    name: "Mallam Aminu Kano International Airport, Kano",
    short: "MAKIA Kano",
    terminals: ["Terminal 1 · International", "Terminal 2 · Domestic"],
  },
  {
    name: "Akanu Ibiam International Airport, Enugu",
    short: "ENIA Enugu",
    terminals: ["International Terminal", "Domestic Terminal"],
  },
];

export const incidentTypes = [
  "Suspected Infectious Disease Concern",
  "Screening Follow-up",
  "Unusual Illness Observation",
  "Screening Compliance Concern",
  "Crowd / Queue Health Concern",
  "Other Incident",
];
