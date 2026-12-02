import {
  getMessagesForContact,
  syncMessagesForConversation,
} from "@/lib/db/messageRepo";
import { useChatStore } from "@/store/ChatStore";
import { messageInterface } from "@/Types/ContactsType";
import { useEffect, useState } from "react";
import { deleteMessage } from "../lib/db/messageRepo";
import { useAuth } from "@/store/AuthStore";
import { getConversationId } from "@/utils/getConversation.utils";

async function getCachedMsgs(id: string): Promise<messageInterface[]> {
  return getMessagesForContact(id);
}

const EMPTY_MESSAGES: messageInterface[] = []; // stable reference (infinite-loop se bachne ke liye)

export default function useMessages() {
  const [isSyncingMessages, setIsSyncingMessages] = useState(false);
  const { user: currentUser } = useAuth();
  const selectedContact = useChatStore((state) => state.selectedContact);
  const { deleteMsg, pushMessage } = useChatStore();

  // displayMessages — ab local state nahi, seedha store se derive
  const displayMessages = useChatStore((state) =>
    selectedContact
      ? state.messagesByContactId[selectedContact._id ?? ""]
      : EMPTY_MESSAGES,
  );

  useEffect(() => {
    setIsSyncingMessages(false);
    if (!selectedContact || !currentUser) return;

    const conversationId = getConversationId(
      currentUser._id,
      selectedContact._id,
    );
    let mounted = true;

    const loadAndSync = async () => {
      try {
        const cachedMessages = await getCachedMsgs(selectedContact._id);
        if (!mounted) return;

        cachedMessages.forEach((msg) => pushMessage(msg, currentUser?._id));

        setIsSyncingMessages(true);
        const freshMessages = await syncMessagesForConversation(
          conversationId,
          currentUser?._id,
          selectedContact?._id,
          50,
        );
        if (!mounted) return;

        freshMessages.forEach((msg) => pushMessage(msg, currentUser?._id));
      } catch (error) {
        if (mounted) {
          console.error("Failed to synchronize messages:", error);
        }
      } finally {
        if (mounted) setIsSyncingMessages(false);
      }
    };

    void loadAndSync();

    return () => {
      mounted = false;
    };
  }, [selectedContact, currentUser?._id, pushMessage]);

  const deleteUserMsg = (msgId: string) => {
    if (msgId && selectedContact?._id) deleteMsg(msgId, selectedContact._id);
    if (msgId) void deleteMessage(msgId);
  };

  return { displayMessages, deleteUserMsg, isSyncingMessages };
}
