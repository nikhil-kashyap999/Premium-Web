"use client";

import { useEffect, useRef } from "react";
import ChatBubble from "../ChatBubble/ChatBubble";
import useMessages from "@/hooks/useMessages";
import { messageInterface } from "@/Types/ContactsType";

function MessagesContainer() {
  const { displayMessages, isSyncingMessages } = useMessages();
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    console.log(displayMessages[0]);
  }, [displayMessages.length]);

  return (
    <div className="relative w-full h-full min-h-0 flex-1">
      {isSyncingMessages && (
        <div className="absolute top-2 left-1/2 z-10 -translate-x-1/2 rounded-full border border-white/10 bg-neutral-900/90 px-3 py-1 text-xs text-white/70 shadow-sm">
          <span className="mr-2 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
          Syncing messages
        </div>
      )}
      <div className="w-full h-full overflow-x-hidden overflow-y-auto lg:px-4">
        {displayMessages.map((message: messageInterface) => (
          <ChatBubble
            id={message.id}
            sended={message.intent}
            message={message.message}
            status={message.status}
            key={message.id}
          />
        ))}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}

export default MessagesContainer;
