import express from "express";
import { protectRoute } from "../middleware/protectRoute.js";
import { 
  createSession, 
  getActiveSessions, 
  getMyRecentSessions, 
  getSessionById, 
  requestJoinSession,
  respondToJoinRequest,
  cancelJoinRequest,
  endSession,
  saveSubmission
} from "../controllers/sessionController.js";

const router = express.Router();

// 1. STATIC ROUTES (Must come first)
router.post("/", protectRoute, createSession);
router.get("/active", protectRoute, getActiveSessions);
router.get("/recent", protectRoute, getMyRecentSessions);

// 2. DYNAMIC ROUTES
router.get("/:id", protectRoute, getSessionById);
router.post("/:id/request-join", protectRoute, requestJoinSession);
router.post("/:id/respond-request", protectRoute, respondToJoinRequest);
router.post("/:id/cancel-request", protectRoute, cancelJoinRequest);
router.post("/:id/end", protectRoute, endSession);
router.post("/:id/submission", protectRoute, saveSubmission);

export default router;