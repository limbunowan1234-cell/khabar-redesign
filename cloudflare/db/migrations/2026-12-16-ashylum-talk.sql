-- Talk in OUTWIT friend rooms (/play/outwit?room=CODE): text chat and voice.
-- Kept out of ashylum_rooms so a chat line never collides with a game move.
--  * ashylum_chat: short messages (max 120 chars) a seated player sends.
--  * ashylum_voice: which seats have their mic on, refreshed while they poll.
--  * ashylum_signals: WebRTC offers/answers passed between two seats so their
--    phones can open a direct audio call. The audio itself never touches the
--    Worker. Everything is deleted two days after the room goes quiet.

CREATE TABLE ashylum_chat (
  id    INTEGER PRIMARY KEY AUTOINCREMENT,
  code  TEXT NOT NULL,
  seat  INTEGER NOT NULL,
  text  TEXT NOT NULL,
  at    INTEGER NOT NULL                  -- ms since epoch
);
CREATE INDEX ashylum_chat_room ON ashylum_chat (code, id);

CREATE TABLE ashylum_voice (
  code  TEXT NOT NULL,
  seat  INTEGER NOT NULL,
  at    INTEGER NOT NULL,                 -- last heartbeat, ms
  PRIMARY KEY (code, seat)
);

CREATE TABLE ashylum_signals (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  code       TEXT NOT NULL,
  from_seat  INTEGER NOT NULL,
  to_seat    INTEGER NOT NULL,
  kind       TEXT NOT NULL,               -- offer | answer
  data       TEXT NOT NULL,
  at         INTEGER NOT NULL
);
CREATE INDEX ashylum_signals_to ON ashylum_signals (code, to_seat, id);
