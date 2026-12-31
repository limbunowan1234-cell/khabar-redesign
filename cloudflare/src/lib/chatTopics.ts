// Anonymous topic counts for Ghumti AI chats.
//
// Each chat message is sorted by simple keyword rules into an area, a topic and
// a script, and only a daily counter for that combination is raised. The
// message text, the IP address and anything else that could identify the
// reader are never stored. Counters older than RETENTION_DAYS are deleted.

export const RETENTION_DAYS = 180;

// Order matters: the first area whose words appear wins.
const AREA_WORDS: [string, RegExp][] = [
  ['sikkim', /sikkim|gangtok|rangpo|singtam|namchi|ravangla|pelling|jorethang|melli|nathula|tsomgo|lachung|lachen|सिक्किम|गान्तोक|गंगटोक|रङ्पो|रंगपो|नाम्ची/i],
  ['kalimpong', /kalimpong|kalimpo|teesta|tista|lava|lolegaon|pedong|algarah|rambi|कालिम्पोङ|कालेबुङ|कालिम्पोंग|टिस्टा|तिस्ता/i],
  ['mirik', /mirik|pashupati|pasupati|sukhia|मिरिक|पशुपति/i],
  ['kurseong', /kurseong|kharsang|dow ?hill|rohini|pankhabari|tindharia|gayabari|खरसाङ|कर्सियांग|रोहिणी|पंखाबारी/i],
  ['siliguri', /siliguri|siligudi|silguri|sevoke|sevok|bagdogra|matigara|sukna|njp|सिलगढी|सिलिगुडी|सिलीगुड़ी|सेवक|बागडोगरा/i],
  ['darjeeling', /darjeeling|darjiling|ghoom|\bghum\b|sonada|jorebunglow|bijanbari|lebong|tiger hill|batasia|दार्जिलिङ|दार्जीलिङ|दार्जिलिंग|घुम|सोनादा/i],
];

const TOPIC_WORDS: [string, RegExp][] = [
  ['emergency', /accident|injur|ambulance|\b112\b|emergency|hurt|दुर्घटना|घाइते|एम्बुलेन्स/i],
  ['landslide', /landslide|land slide|slide|pahiro|paheero|पहिरो|भूस्खलन/i],
  ['road open / closed', /block|closed|close|open|band\b|bandh|khula|khulla|बन्द|बंद|खुला|खुल्ला|status|condition|halat|अवस्था/i],
  ['traffic / jam', /traffic|jam|queue|line ma|जाम|ट्राफिक/i],
  ['weather', /rain|snow|fog|weather|mist|ice|cold|pani par|barsa|मौसम|पानी|हिउँ|हिमपात|कुहिरो/i],
  ['route / travel time', /route|which way|how to go|how long|distance|\bkm\b|hours?|reach|via|kasari|kati|bato|baato|बाटो|कसरी|कति|रुट|दूरी/i],
  ['taxi / bus / fare', /taxi|bus|jeep|share|fare|bhada|ticket|train|toy train|flight|bagdogra airport|गाडी|भाडा|बस|ट्याक्सी/i],
  ['greeting / small talk', /^\s*(hi|hello|hey|namaste|namaskar|thanks|thank you|dhanyabad|who are you|k cha|ke cha)\b|नमस्ते|नमस्कार|धन्यवाद/i],
];

export function sortChatMessage(text: string): { area: string; topic: string; script: string } {
  const area = AREA_WORDS.find(([, re]) => re.test(text))?.[0] || 'not named';
  const topic = TOPIC_WORDS.find(([, re]) => re.test(text))?.[0] || 'other';
  const script = /[\u0900-\u097F]/.test(text) ? 'Devanagari' : 'Roman / English';
  return { area, topic, script };
}

// Raises today's counter for this message. newChat = it was the first message
// of a conversation. Never throws: chat must keep working if this fails.
export async function countChatTopic(db: D1Database, text: string, newChat: boolean): Promise<void> {
  try {
    const { area, topic, script } = sortChatMessage(text);
    const day = new Date().toISOString().slice(0, 10);
    await db.batch([
      db
        .prepare(
          `INSERT INTO ghumti_chat_topics (day, area, topic, script, messages, new_chats) VALUES (?, ?, ?, ?, 1, ?)
           ON CONFLICT (day, area, topic, script) DO UPDATE SET messages = messages + 1, new_chats = new_chats + excluded.new_chats`
        )
        .bind(day, area, topic, script, newChat ? 1 : 0),
      db.prepare(`DELETE FROM ghumti_chat_topics WHERE day < date('now', '-${RETENTION_DAYS} days')`),
    ]);
  } catch (err) {
    console.error('ghumti chat topic count failed', err);
  }
}
