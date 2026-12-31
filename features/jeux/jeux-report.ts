import { supabase } from "@/lib/supabase/client";

/**
 * Remet à l'équipe les questions signalées par un joueur, par le chemin qui
 * existe déjà : la demande d'aide (aucune table nouvelle). Vrai si elle est
 * enregistrée. Cinq demandes par compte et par jour : le jeu n'en envoie qu'une.
 */
export async function sendReport(message: string): Promise<boolean> {
  const { data, error } = await supabase.rpc("create_support_request", {
    p_topic: "other", p_message: message, p_order_ref: null, p_seller_id: null, p_source: "web",
  });
  return !error && (data as { success?: boolean } | null)?.success === true;
}
