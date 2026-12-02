import { messageInterface } from "@/Types/ContactsType";
import { DBSchema, IDBPDatabase, openDB } from "idb";

export interface MessageSyncState {
  conversationId: string;
  after: string;
  updatedAt: number;
}

interface ChatDB extends DBSchema {
  messages: {
    key: string;
    value: messageInterface;
    indexes: {
      "by-partner": string;
    };
  };
  syncState: {
    key: string;
    value: MessageSyncState;
  };
}

let dbInstance: IDBPDatabase<ChatDB> | null = null;
export async function getDB() {
  if (dbInstance) return dbInstance;

  dbInstance = await openDB<ChatDB>("sendme-chat-db", 2, {
    upgrade(db) {
      if (!db.objectStoreNames.contains("messages")) {
        const store = db.createObjectStore("messages", { keyPath: "id" });
        store.createIndex("by-partner", "partnerid");
      } else if (!db.objectStoreNames.contains("syncState")) {
        // Existing messages store is retained on a version upgrade.
      }

      if (!db.objectStoreNames.contains("syncState")) {
        db.createObjectStore("syncState", { keyPath: "conversationId" });
      }
    },
  });
  return dbInstance;
}
