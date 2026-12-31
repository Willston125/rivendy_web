"use client";

import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase/client";

/**
 * Le SALON : deux appareils qui jouent ensemble (canaux Realtime autorisés par
 * le propriétaire le 2026-12-26). Un canal de diffusion par code, le même que
 * celui de l'application (`game_rooms.dart`) : aucune table, aucun message
 * gardé, aucun identifiant de compte.
 */
export type GameRoom = { send: (message: unknown) => void; close: () => void };

const EVENT = "m";
/** Ce qui est dit avant l'ouverture du canal ; les plus vieux d'abord oubliés. */
const MAX_WAITING = 24;

export function openRoom(topic: string, onMessage: (message: unknown) => void): GameRoom {
  const waiting: unknown[] = [];
  let ready = false;
  let closed = false;
  const channel: RealtimeChannel = supabase.channel(topic, { config: { broadcast: { ack: false, self: false } } });
  const push = (message: unknown) => { void channel.send({ type: "broadcast", event: EVENT, payload: { m: message } }).catch(() => {}); };
  channel
    .on("broadcast", { event: EVENT }, (received) => { if (!closed) onMessage((received.payload as { m?: unknown } | undefined)?.m); })
    .subscribe((status) => {
      ready = status === "SUBSCRIBED";
      if (ready) waiting.splice(0).forEach(push);
    });
  return {
    send(message) {
      if (closed) return;
      if (ready) return push(message);
      if (waiting.length >= MAX_WAITING) waiting.shift();
      waiting.push(message);
    },
    close() {
      if (closed) return;
      closed = true;
      void supabase.removeChannel(channel);
    },
  };
}
