import { Status } from "@/Types/BareMessageType";
import { getDB, MessageSyncState } from "./chatDB";
import { messageInterface, IntentType } from "@/Types/ContactsType";
import axiosInstance from "@/lib/axiosInterceptor/axios";

export async function saveMessage(msg: messageInterface) {
  const db = await getDB();
  await db.put("messages", msg);
}

export async function getMessagesForContact(
  partnerid: string,
): Promise<messageInterface[]> {
  const db = await getDB();
  const messages = await db.getAllFromIndex("messages", "by-partner", partnerid);
  return messages.sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );
}

export async function saveMessagesBulk(messages: messageInterface[]) {
  const db = await getDB();
  const tx = db.transaction("messages", "readwrite");
  await Promise.all(messages.map((msg) => tx.store.put(msg)));
  await tx.done;
}

export async function deleteMessage(id: string) {
  const db = await getDB();
  await db.delete("messages", id);
}

export async function updateMessageStatusInDB(msgid: string, status: Status) {
  const db = await getDB();
  const tx = db.transaction("messages", "readwrite");
  const existing = await tx.store.get(msgid);
  if (existing) {
    await tx.store.put({ ...existing, status: status });
  }
  await tx.done;
}

export async function getSyncState(conversationId: string) {
  const db = await getDB();
  return db.get("syncState", conversationId);
}

export async function saveSyncState(conversationId: string, after: string) {
  const db = await getDB();
  const state: MessageSyncState = {
    conversationId,
    after,
    updatedAt: Date.now(),
  };
  await db.put("syncState", state);
}

export interface ServerMessage {
  id?: string;
  _id?: string;
  messageId?: string;
  messageid?: string;
  senderid?: string;
  senderId?: string;
  receiverid?: string;
  receiverId?: string;
  message?: string;
  content?: string;
  text?: string;
  status?: Status;
  createdAt?: string | number;
  created_at?: string | number;
}

export function normalizeServerMessage(
  raw: ServerMessage,
  conversationId: string,
  currentUserId: string | undefined,
): messageInterface | null {
  const id = String(raw.messageId ?? raw.messageid ?? raw.id ?? raw._id ?? "");
  const senderid = raw.senderid ?? raw.senderId;
  const receiverid = raw.receiverid ?? raw.receiverId;
  if (!id || !senderid || !receiverid) return null;

  const partnerid = senderid === currentUserId ? receiverid : senderid;
  // if (partnerid !== conversationId) return null;

  return {
    id,
    senderid,
    receiverid,
    partnerid,
    message: raw.message ?? raw.content ?? raw.text ?? "",
    intent: senderid === currentUserId ? "sent" : "received",
    status: raw.status ?? "Delivered",
    createdAt: raw.createdAt ?? raw.created_at ?? Date.now(),
  };
}

function extractServerMessages(payload: unknown): ServerMessage[] {
  if (Array.isArray(payload)) return payload as ServerMessage[];
  if (!payload || typeof payload !== "object") return [];

  const body = payload as Record<string, unknown>;
  for (const key of ["messages", "data", "items", "results"]) {
    const value = body[key];
    if (Array.isArray(value)) return value as ServerMessage[];
    if (value && typeof value === "object") {
      const nested = value as Record<string, unknown>;
      for (const nestedKey of ["messages", "data", "items", "results"]) {
        if (Array.isArray(nested[nestedKey])) {
          return nested[nestedKey] as ServerMessage[];
        }
      }
    }
  }
  return [];
}

export async function syncMessagesForConversation(
  conversationId: string,
  currentUserId: string | undefined,
  participantId: string,
  limit = 50,
): Promise<messageInterface[]> {
  try {
    const localMessages = await getMessagesForContact(participantId);
    // const syncState = await getSyncState(conversationId);
    const lastLocalId = localMessages.at(-1)?.id;
    let after = lastLocalId;
    const allSynced: messageInterface[] = [];
    // A short hard limit prevents a bad API cursor from creating an infinite loop.
    for (let page = 0; page < 20; page += 1) {
      const response = await axiosInstance.get("/api/message/after", {
        params: {
          conversationId,
          limit,
          ...(after ? { after } : {}),
        },
      });

      const rawMessages = extractServerMessages(response.data.items);
      if (rawMessages.length === 0) break;

      const normalized = rawMessages
        .map((raw) => normalizeServerMessage(raw, conversationId, currentUserId))
        .filter((message): message is messageInterface => message !== null);

      if (normalized.length === 0) break;
      await saveMessagesBulk(normalized);
      allSynced.push(...normalized);

      const pageAfter = normalized.at(-1)?.id;
      if (!pageAfter || pageAfter === after) break;

      after = pageAfter;
      await saveSyncState(conversationId, after);

      if (rawMessages.length < limit) break;
    }

    return allSynced;
  } catch (error: unknown) {
    console.error(
      `[syncMessagesForConversation] Failed to sync conversation ${conversationId}:`,
      error,
    );
    return [];
  }
}