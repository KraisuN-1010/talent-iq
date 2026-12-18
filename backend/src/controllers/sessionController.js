import mongoose from "mongoose";
import Session from "../models/Session.js";
import User from "../models/User.js";
import { streamClient, chatClient } from "../lib/stream.js";

export async function createSession(req, res) {
  try {
    const { problem, difficulty } = req.body;
    const userId = req.user._id;   // MongoDB _id for DB relations
    const clerkId = req.user.clerkId; // Clerk ID for Stream operations

    if (!problem || !difficulty) {
      return res.status(400).json({ msg: "Problem and difficulty are required" });
    }

    // Pre-generate the session _id so we can reference it in all three parallel ops
    const sessionId = new mongoose.Types.ObjectId();
    const callId = `session_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

    const call = streamClient.video.call("default", callId);
    const channel = chatClient.channel("messaging", sessionId.toString(), {
      name: `Session ${problem} (${difficulty})`,
      created_by_id: clerkId,
      members: [clerkId],
    });

    // Run all three I/O-bound operations concurrently to eliminate serial latency
    await Promise.all([
      Session.create({
        _id: sessionId,
        problem,
        difficulty,
        host: userId,
        callId,
        status: "open",
      }),
      call.getOrCreate({
        data: {
          created_by_id: clerkId,
          members: [{ user_id: clerkId }],
          custom: { problem, difficulty, sessionId: sessionId.toString() },
        },
      }),
      channel.create(),
    ]);

    res.status(201).json({
      msg: "Session created successfully",
      sessionId,
      callId,
    });
  } catch (error) {
    console.error("Error creating session:", error);
    res.status(500).json({ msg: "Failed to create session" });
  }
}

export async function getActiveSessions(_, res) {
  try {
    const sessions = await Session.find({ status: "open" })
      .populate("host", "name email clerkId")
      .sort({ createdAt: -1 })
      .limit(20);

    res.status(200).json(sessions);
  } catch (error) {
    console.error("Error fetching active sessions:", error);
    res.status(500).json({ msg: "Failed to fetch active sessions" });
  }
}

export async function getMyRecentSessions(req, res) {
  try {
    const userId = req.user._id;

    const sessions = await Session.find({
      status: "completed",
      $or: [
        { host: new mongoose.Types.ObjectId(userId) },
        { participant: new mongoose.Types.ObjectId(userId) },
      ],
    })
      .populate("host", "name email clerkId profileImage")
      .populate("participant", "name email clerkId profileImage")
      .sort({ updatedAt: -1, createdAt: -1 })
      .limit(20);

    res.status(200).json(sessions);
  } catch (error) {
    console.error("Error fetching my recent sessions:", error);
    res.status(500).json({ msg: "Failed to fetch my recent sessions" });
  }
}

export async function getSessionById(req, res) {
  try {
    const { id } = req.params;
    const userId = req.user._id.toString();

    const session = await Session.findById(id)
      .populate("host", "name email clerkId")
      .populate("participant", "name email clerkId")
      .populate("pendingRequests.user", "name email clerkId");

    if (!session) {
      return res.status(404).json({ msg: "Session not found" });
    }

    const isHost = session.host._id.toString() === userId;
    const isParticipant = session.participant?._id.toString() === userId;

    // Redact sensitive room details for non-members to prevent pre-approval content leaks
    if (!isHost && !isParticipant) {
      return res.status(200).json({
        _id: session._id,
        status: session.status,
        host: session.host,
        problem: session.problem,
        difficulty: session.difficulty,
        pendingRequests: session.pendingRequests,
      });
    }

    res.status(200).json(session);
  } catch (error) {
    console.error("Error fetching session by ID:", error);
    res.status(500).json({ msg: "Failed to fetch session by ID" });
  }
}

export async function requestJoinSession(req, res) {
  try {
    const { id } = req.params;
    const userId = req.user._id;

    // Atomically push the request only if all preconditions hold — prevents duplicates and race conditions
    const session = await Session.findOneAndUpdate(
      {
        _id: id,
        status: "open",
        participant: null,
        host: { $ne: userId },
        "pendingRequests.user": { $ne: userId },
      },
      { $push: { pendingRequests: { user: userId } } },
      { new: true }
    ).populate("host", "clerkId");

    if (!session) {
      const existingSession = await Session.findById(id);
      if (!existingSession) return res.status(404).json({ msg: "Session not found" });
      if (existingSession.host.toString() === userId.toString()) {
        return res.status(400).json({ msg: "You cannot join your own session" });
      }
      if (existingSession.status !== "open" || existingSession.participant) {
        return res.status(400).json({ msg: "Session is no longer open" });
      }
      return res.status(409).json({ msg: "Join request already submitted" });
    }

    // Notify the host in real-time via Stream Chat custom event
    try {
      const channel = chatClient.channel("messaging", session._id.toString());
      await channel.sendEvent({ 
        type: "join_request", 
        user_id: session.host.clerkId, // Send on behalf of host to avoid 403
        applicantId: req.user.clerkId 
      });
    } catch (e) {
      console.warn("Stream event warning (join_request):", e.message);
    }

    res.status(200).json({
      msg: "Join request submitted",
      sessionId: session._id,
    });
  } catch (error) {
    console.error("Error joining session:", error);
    res.status(500).json({ msg: "Failed to join session" });
  }
}

export async function endSession(req, res) {
  try {
    const { id } = req.params;
    const userId = req.user._id;

    const session = await Session.findById(id);
    if (!session) {
      return res.status(404).json({ msg: "Session not found" });
    }

    if (session.host.toString() !== userId.toString()) {
      return res.status(403).json({ msg: "Only the host can end the session" });
    }

    session.status = "completed";
    await session.save();

    try {
      const call = streamClient.video.call("default", session.callId);
      await call.endCall();
    } catch (e) {
      console.warn("Video call already ended or not found");
    }

    try {
      const channel = chatClient.channel("messaging", session._id.toString());
      await channel.sendEvent({ type: "session:ended" });
    } catch (e) {
      console.warn("Chat channel not found for event");
    }

    res.status(200).json({ msg: "Session ended successfully" });
  } catch (error) {
    console.error("Error ending session:", error);
    res.status(500).json({ msg: "Failed to end session" });
  }
}

export async function respondToJoinRequest(req, res) {
  try {
    const { id } = req.params;
    const { requesterId, action } = req.body;
    const session = await Session.findById(id)
      .populate("pendingRequests.user", "clerkId")
      .populate("host", "clerkId"); // POPULATE HOST FOR STREAM EVENTS

    if (!session) return res.status(404).json({ msg: "Session not found" });
    if (session.host._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({ msg: "Only the host can respond to requests" });
    }
    if (!requesterId || !["accept", "reject"].includes(action)) {
      return res.status(400).json({ msg: "requesterId and a valid action are required" });
    }

    const request = session.pendingRequests.find(
      (pendingRequest) => pendingRequest.user._id.toString() === requesterId
    );
    if (!request) return res.status(404).json({ msg: "Join request not found" });

    if (action === "reject") {
      session.pendingRequests = session.pendingRequests.filter(
        (pendingRequest) => pendingRequest.user._id.toString() !== requesterId
      );
      await session.save();
      return res.status(200).json({ msg: "Join request rejected" });
    }

    if (session.status !== "open" || session.participant) {
      return res.status(400).json({ msg: "Session is no longer open" });
    }

    const requester = await User.findById(requesterId).select("clerkId");
    if (!requester) return res.status(404).json({ msg: "Requester not found" });

    session.participant = requesterId;
    session.status = "in-progress";
    session.pendingRequests = [];
    await session.save();

    const channel = chatClient.channel("messaging", session._id.toString());
    const call = streamClient.video.call("default", session.callId);

    // Add participant to chat, grant video permissions, and notify them — all in parallel
    // Catch individual promises so a single stream failure doesn't 500 the request
    await Promise.all([
      channel.addMembers([requester.clerkId]).catch(e => console.warn("Failed to add member:", e.message)),
      call.updateCallMembers({
        update_members: [{ user_id: requester.clerkId }],
      }).catch(e => console.warn("Failed to update call members:", e.message)),
      channel.sendEvent({ 
        type: "join_request_accepted", 
        user_id: session.host.clerkId,
        applicantId: requester.clerkId 
      }).catch(e => console.warn("Failed to send join_request_accepted event:", e.message)),
    ]);

    res.status(200).json({ msg: "Join request accepted", sessionId: session._id });
  } catch (error) {
    console.error("Error responding to join request:", error);
    res.status(500).json({ msg: "Failed to respond to join request" });
  }
}

export async function cancelJoinRequest(req, res) {
  try {
    const session = await Session.findOneAndUpdate(
      { _id: req.params.id, status: "open", "pendingRequests.user": req.user._id },
      { $pull: { pendingRequests: { user: req.user._id } } },
      { new: true }
    );
    if (!session) return res.status(404).json({ msg: "Pending join request not found" });
    res.status(200).json({ msg: "Join request cancelled" });
  } catch (error) {
    console.error("Error cancelling join request:", error);
    res.status(500).json({ msg: "Failed to cancel join request" });
  }
}

export async function saveSubmission(req, res) {
  try {
    const { id } = req.params;
    const { code, language, status, passedTests, totalTests, output, runtime, memory } = req.body;
    const userId = req.user._id;

    const session = await Session.findById(id);
    if (!session) return res.status(404).json({ msg: "Session not found" });

    if (session.status !== "in-progress") {
      return res.status(400).json({ msg: "Session is not in progress" });
    }

    session.submissionResults = {
      code,
      language,
      status,
      passedTests,
      totalTests,
      output,
      runtime,
      memory,
      updatedAt: Date.now()
    };
    await session.save();

    try {
      const channel = chatClient.channel("messaging", session._id.toString());
      await channel.sendEvent({
        type: "code:execution_result",
        submission: session.submissionResults
      });
    } catch (e) {
      console.warn("Failed to send chat event for submission:", e);
    }

    res.status(200).json({ msg: "Submission saved", submissionResults: session.submissionResults });
  } catch (error) {
    console.error("Error saving submission:", error);
    res.status(500).json({ msg: "Failed to save submission" });
  }
}