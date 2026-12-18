import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { sessionApi } from "../api/sessions";

export const useCreateSession = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ["createSession"],
    mutationFn: (data) => sessionApi.createSession(data),
    onSuccess: () => {
      toast.success("Session created successfully!");
      queryClient.invalidateQueries({ queryKey: ["activeSessions"] });
    },
    onError: (error) => toast.error(error.response?.data?.message || "Failed to create room"),
  });
};

export const useActiveSessions = () => {
  return useQuery({
    queryKey: ["activeSessions"],
    queryFn: () => sessionApi.getActiveSession(), 
  });
};

export const useMyRecentSessions = () => {
  return useQuery({
    queryKey: ["myRecentSessions"],
    queryFn: () => sessionApi.getRecentSessions(), 
  });
};

export const useSessionById = (id) => {
  return useQuery({
    queryKey: ["session", id],
    queryFn: () => sessionApi.getSessionById(id),
    enabled: !!id,
    refetchInterval: 5000,
  });
};

export const useRequestJoinSession = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ["requestJoinSession"],
    mutationFn: (id) => sessionApi.requestJoinSession(id),
    onSuccess: () => {
      toast.success("Join request submitted!");
      queryClient.invalidateQueries({ queryKey: ["activeSessions"] });
    },
    onError: (error) => toast.error(error.response?.data?.msg || "Failed to request session"),
  });
};

export const useRespondToJoinRequest = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, requesterId, action }) =>
      sessionApi.respondToJoinRequest(id, { requesterId, action }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["session", variables.id] });
    },
  });
};

export const useEndSession = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ["endSession"],
    mutationFn: (id) => sessionApi.leaveSession(id),
    onSuccess: () => {
      toast.success("Session ended successfully!");
      queryClient.invalidateQueries({ queryKey: ["activeSessions"] });
      queryClient.invalidateQueries({ queryKey: ["myRecentSessions"] });
    },
    onError: (error) => toast.error(error.response?.data?.message || "Failed to end session"),
  });
};

export const useCancelJoinRequest = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id) => sessionApi.cancelJoinRequest(id),
    onSuccess: (_, id) => {
      toast.success("Join request cancelled");
      queryClient.invalidateQueries({ queryKey: ["session", id] });
    },
    onError: (error) => toast.error(error.response?.data?.msg || "Failed to cancel request"),
  });
};

export const useSaveSubmission = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }) => sessionApi.saveSubmission(id, data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["session", variables.id] });
    },
    onError: (error) => toast.error(error.response?.data?.msg || "Failed to save submission"),
  });
};