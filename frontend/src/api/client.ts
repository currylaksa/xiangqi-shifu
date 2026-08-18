import type { MoveResultResponse, PositionResponse } from "./types";

const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://127.0.0.1:8000/api";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail ?? `请求失败：${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  newGame(fen?: string): Promise<PositionResponse> {
    return request("/game/new", { method: "POST", body: JSON.stringify({ fen: fen ?? null }) });
  },
  getPosition(): Promise<PositionResponse> {
    return request("/game/position");
  },
  makeMove(fromSq: string, toSq: string): Promise<MoveResultResponse> {
    return request("/game/move", {
      method: "POST",
      body: JSON.stringify({ from_sq: fromSq, to_sq: toSq }),
    });
  },
  engineMove(): Promise<MoveResultResponse> {
    return request("/game/engine_move", { method: "POST" });
  },
};
