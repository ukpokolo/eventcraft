import type {
  Event, CreateEventInput, UpdateEventInput,
  Guest, CreateGuestInput, UpdateGuestInput,
  Reminder, CreateReminderInput,
  CardTemplate,
  AuthSession, LoginInput, RegisterInput,
} from "@/types";

import { demoRequest, isDemo } from "@/lib/demo";

const API_BASE = "/api";
export const SESSION_KEY = "eventcraft_session";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  if (isDemo()) {
    return demoRequest<T>(path, init);
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });

  // The session cookie has expired or is gone: forget the user and sign in again.
  if (response.status === 401 && !path.startsWith("/auth/")) {
    localStorage.removeItem(SESSION_KEY);
    window.location.assign("/login");
  }

  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(error?.message ?? `Request failed with ${response.status}`);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

const jsonBody = (data: unknown) => JSON.stringify(data);

export const eventsApi = {
  getAll: () =>
    request<Event[]>("/events"),

  getById: (id: number) =>
    request<Event>(`/events/${id}`),

  create: (data: CreateEventInput) =>
    request<Event>("/events", { method: "POST", body: jsonBody(data) }),

  update: (id: number, data: UpdateEventInput) =>
    request<Event>(`/events/${id}`, { method: "PATCH", body: jsonBody(data) }),

  remove: (id: number) =>
    request<void>(`/events/${id}`, { method: "DELETE" }),
};

export const guestsApi = {
  getAll: () =>
    request<Guest[]>("/guests"),

  getByEvent: (eventId: number) =>
    request<Guest[]>(`/guests?eventId=${eventId}`),

  create: (data: CreateGuestInput) =>
    request<Guest>("/guests", { method: "POST", body: jsonBody(data) }),

  update: (id: number, data: UpdateGuestInput) =>
    request<Guest>(`/guests/${id}`, { method: "PATCH", body: jsonBody(data) }),

  remove: (id: number) =>
    request<void>(`/guests/${id}`, { method: "DELETE" }),
};

export const remindersApi = {
  getAll: () =>
    request<Reminder[]>("/reminders"),

  getByEvent: (eventId: number) =>
    request<Reminder[]>(`/reminders?eventId=${eventId}`),

  create: (data: CreateReminderInput) =>
    request<Reminder>("/reminders", {
      method: "POST",
      body: jsonBody({
        ...data,
        status: "scheduled",
        createdAt: new Date().toISOString().slice(0, 10),
      }),
    }),

  update: (id: number, data: Partial<Reminder>) =>
    request<Reminder>(`/reminders/${id}`, { method: "PATCH", body: jsonBody(data) }),

  remove: (id: number) =>
    request<void>(`/reminders/${id}`, { method: "DELETE" }),
};

export const templatesApi = {
  getAll: () =>
    request<CardTemplate[]>("/templates"),
};

// Passwords are checked on the server; the browser never receives one.
export const authApi = {
  me: () =>
    fetch(`${API_BASE}/auth/me`),

  login: (data: LoginInput) =>
    request<AuthSession>("/auth/login", { method: "POST", body: jsonBody(data) }),

  register: (data: RegisterInput) =>
    request<AuthSession>("/auth/register", { method: "POST", body: jsonBody(data) }),

  logout: () =>
    request<void>("/auth/logout", { method: "POST" }),
};
