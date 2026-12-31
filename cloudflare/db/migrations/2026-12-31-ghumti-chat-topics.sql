-- Anonymous daily counts of what Ghumti AI is asked about (area, topic and
-- script, sorted by keyword rules in src/lib/chatTopics.ts). Holds no message
-- text, IP address, install ID or account. Rows older than 180 days are deleted.
CREATE TABLE IF NOT EXISTS ghumti_chat_topics (
  day       TEXT NOT NULL,                   -- UTC date, YYYY-MM-DD
  area      TEXT NOT NULL,                   -- darjeeling | kurseong | ... | not named
  topic     TEXT NOT NULL,                   -- landslide | weather | ... | other
  script    TEXT NOT NULL,                   -- Devanagari | Roman / English
  messages  INTEGER NOT NULL DEFAULT 0,
  new_chats INTEGER NOT NULL DEFAULT 0,      -- messages that started a conversation
  PRIMARY KEY (day, area, topic, script)
);
