import { useState, useEffect } from "react";
import { StreamChat } from "stream-chat";
import toast from "react-hot-toast";
import { initializeStreamClient, disconnectStreamClient } from "../lib/stream";
import { sessionApi } from "../api/sessions";

const useStreamClient = (session, loadingSession, isHost, isParticipant) => {
  const [streamClient, setStreamClient] = useState(null);
  const [call, setCall] = useState(null);
  const [chatClient, setChatClient] = useState(null);
  const [channel, setChannel] = useState(null);
  const [isInitializingCall, setIsInitializingCall] = useState(true);

  // Strict check to ensure we only join when fully authorized
  const isAcceptedParticipant = isHost || (isParticipant && session?.status === "in-progress");
  const callId = session?.callId;

  useEffect(() => {
    // If not loaded or no access, stop loading and return
    if (loadingSession) return;
    
    if (!callId || !isAcceptedParticipant || session.status === "completed" || session.status === "cancelled") {
      setIsInitializingCall(false);
      return;
    }

    let isMounted = true;
    let videoCall = null;
    let chatClientInstance = null;

    const joinCall = async () => {
      try {
        const { token, userId, name, userImage } = await sessionApi.getStreamToken();

        const client = await initializeStreamClient(
          { id: userId, name, image: userImage },
          token
        );
        
        if (!isMounted) return;
        setStreamClient(client);

        // Join the exact callId stored on the session
        videoCall = client.call("default", callId);
        await videoCall.join({ create: false });
        
        if (!isMounted) return;
        setCall(videoCall);

        const apiKey = import.meta.env.VITE_STREAM_API_KEY;
        chatClientInstance = StreamChat.getInstance(apiKey);

        await chatClientInstance.connectUser(
          { id: userId, name, image: userImage },
          token
        );
        
        if (!isMounted) return;
        setChatClient(chatClientInstance);

        const chatChannel = chatClientInstance.channel("messaging", session._id);
        await chatChannel.watch();
        
        if (isMounted) {
          setChannel(chatChannel);
        }
      } catch (error) {
        if (isMounted) {
          console.error("Error joining video call after approval:", error);
          toast.error("Couldn't join session");
        }
      } finally {
        if (isMounted) {
          setIsInitializingCall(false);
        }
      }
    };

    joinCall();

    return () => {
      isMounted = false;
      (async () => {
        try {
          if (videoCall) await videoCall.leave();
          if (chatClientInstance) await chatClientInstance.disconnectUser();
          await disconnectStreamClient();
        } catch (error) {
          console.error("Cleanup error:", error);
        }
      })();
    };
  }, [isAcceptedParticipant, callId, session?._id, session?.status, loadingSession]);

  return { streamClient, call, chatClient, channel, isInitializingCall };
};

export default useStreamClient;