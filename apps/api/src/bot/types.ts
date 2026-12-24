/** The bot's internal format (WAC-005). Nothing here knows about WhatsApp. */
export type Lang = "en" | "hi";

export type Input =
  | { type: "text"; text: string }
  | { type: "choice"; id: string; title: string }
  | { type: "location"; lat: number; lng: number; name?: string; address?: string }
  | { type: "media"; kind: "photo" | "document" | "video" | "voice"; mediaId: string; mime?: string; caption?: string }
  | { type: "contact"; name?: string; phone?: string }
  | { type: "unsupported" };

export interface Option { id: string; title: string; description?: string }
export type Reply =
  | { type: "text"; text: string }
  | { type: "buttons"; text: string; buttons: Option[] }
  | { type: "list"; text: string; button: string; rows: Option[] };
