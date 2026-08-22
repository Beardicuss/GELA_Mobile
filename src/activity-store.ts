import AsyncStorage from "@react-native-async-storage/async-storage";

import type { CommandResponse } from "./protocol";

const ACTIVITY_KEY = "gela.activity.v1";
const MAX_HISTORY = 80;
const MAX_FAVOURITES = 24;
const MAX_ROUTINES = 16;
const MAX_STATUS_EVENTS = 40;
export const MAX_ROUTINE_COMMANDS = 6;
export const MAX_COMMAND_LENGTH = 200;

export type CommandSource = "voice" | "text" | "repeat" | "favourite" | "routine";

export interface CommandHistoryEntry {
  id: string;
  transcript: string;
  computerName: string;
  createdAt: string;
  source: CommandSource;
  status: CommandResponse["status"];
  message: string;
}

export interface FavouriteCommand {
  id: string;
  transcript: string;
  createdAt: string;
}

export interface CommandRoutine {
  id: string;
  name: string;
  commands: string[];
  createdAt: string;
}

export type StatusEventKind = "connection" | "attention" | "execution";

export interface StatusEvent {
  id: string;
  kind: StatusEventKind;
  title: string;
  message: string;
  createdAt: string;
}

export interface ActivityData {
  history: CommandHistoryEntry[];
  favourites: FavouriteCommand[];
  routines: CommandRoutine[];
  statusEvents: StatusEvent[];
}

const EMPTY_ACTIVITY: ActivityData = { history: [], favourites: [], routines: [], statusEvents: [] };
const createId = () => `${Date.now()}-${Math.random().toString(16).slice(2)}`;
const normalizedKey = (value: string) => value.trim().replace(/\s+/g, " ").toLocaleLowerCase("ka-GE");
const normalizedSafetyKey = (value: string) => normalizedKey(value).replace(/^გელა[\s,!.?]+/u, "").trim();

function sanitizeActivity(value: unknown): ActivityData {
  if (!value || typeof value !== "object") return { ...EMPTY_ACTIVITY };
  const candidate = value as Partial<ActivityData>;
  return {
    history: Array.isArray(candidate.history) ? candidate.history.slice(0, MAX_HISTORY) : [],
    favourites: Array.isArray(candidate.favourites) ? candidate.favourites.slice(0, MAX_FAVOURITES) : [],
    routines: Array.isArray(candidate.routines) ? candidate.routines.slice(0, MAX_ROUTINES) : [],
    statusEvents: Array.isArray(candidate.statusEvents) ? candidate.statusEvents.slice(0, MAX_STATUS_EVENTS) : [],
  };
}

export async function loadActivity(): Promise<ActivityData> {
  const raw = await AsyncStorage.getItem(ACTIVITY_KEY);
  if (!raw) return { ...EMPTY_ACTIVITY };
  try {
    return sanitizeActivity(JSON.parse(raw));
  } catch {
    await AsyncStorage.removeItem(ACTIVITY_KEY);
    return { ...EMPTY_ACTIVITY };
  }
}

async function saveActivity(data: ActivityData): Promise<ActivityData> {
  const sanitized = sanitizeActivity(data);
  await AsyncStorage.setItem(ACTIVITY_KEY, JSON.stringify(sanitized));
  return sanitized;
}

let mutationQueue: Promise<void> = Promise.resolve();

function mutateActivity(mutator: (data: ActivityData) => ActivityData): Promise<ActivityData> {
  const operation = mutationQueue.then(async () => saveActivity(mutator(await loadActivity())));
  mutationQueue = operation.then(() => undefined, () => undefined);
  return operation;
}

export async function addHistoryEntry(
  transcript: string,
  computerName: string,
  source: CommandSource,
  response: CommandResponse,
): Promise<ActivityData> {
  const entry: CommandHistoryEntry = {
    id: createId(),
    transcript: transcript.trim().slice(0, MAX_COMMAND_LENGTH),
    computerName,
    createdAt: new Date().toISOString(),
    source,
    status: response.status,
    message: response.message,
  };
  return mutateActivity((data) => ({ ...data, history: [entry, ...data.history].slice(0, MAX_HISTORY) }));
}

export async function toggleFavourite(transcript: string): Promise<ActivityData> {
  const command = transcript.trim().slice(0, MAX_COMMAND_LENGTH);
  const key = normalizedKey(command);
  return mutateActivity((data) => {
    const existing = data.favourites.find((item) => normalizedKey(item.transcript) === key);
    const favourites = existing
      ? data.favourites.filter((item) => item.id !== existing.id)
      : [{ id: createId(), transcript: command, createdAt: new Date().toISOString() }, ...data.favourites].slice(0, MAX_FAVOURITES);
    return { ...data, favourites };
  });
}

export function isFavourite(data: ActivityData, transcript: string): boolean {
  const key = normalizedKey(transcript);
  return data.favourites.some((item) => normalizedKey(item.transcript) === key);
}

export async function clearHistory(): Promise<ActivityData> {
  return mutateActivity((data) => ({ ...data, history: [] }));
}

export function parseRoutineCommands(value: string): string[] {
  return value.split(/\r?\n/).map((item) => item.trim()).filter(Boolean);
}

export function validateRoutine(name: string, commands: string[], blockedCommands: ReadonlySet<string>): string | null {
  if (!name.trim()) return "Enter a routine name.";
  if (commands.length < 2) return "A routine needs at least two commands, one per line.";
  if (commands.length > MAX_ROUTINE_COMMANDS) return `A routine can contain at most ${MAX_ROUTINE_COMMANDS} commands.`;
  if (commands.some((command) => command.length > MAX_COMMAND_LENGTH)) return `Each command must be ${MAX_COMMAND_LENGTH} characters or less.`;
  if (commands.some((command) => blockedCommands.has(normalizedSafetyKey(command)))) {
    return "Wake, shutdown, restart, and standby commands cannot be saved in routines.";
  }
  return null;
}

export async function addRoutine(name: string, commands: string[]): Promise<ActivityData> {
  const routine: CommandRoutine = {
    id: createId(),
    name: name.trim().slice(0, 60),
    commands: commands.map((command) => command.trim().slice(0, MAX_COMMAND_LENGTH)),
    createdAt: new Date().toISOString(),
  };
  return mutateActivity((data) => ({ ...data, routines: [routine, ...data.routines].slice(0, MAX_ROUTINES) }));
}

export async function removeRoutine(id: string): Promise<ActivityData> {
  return mutateActivity((data) => ({ ...data, routines: data.routines.filter((routine) => routine.id !== id) }));
}

export async function addStatusEvent(kind: StatusEventKind, title: string, message: string): Promise<ActivityData> {
  const event: StatusEvent = {
    id: createId(),
    kind,
    title: title.slice(0, 80),
    message: message.slice(0, 240),
    createdAt: new Date().toISOString(),
  };
  return mutateActivity((data) => ({
    ...data,
    statusEvents: [event, ...data.statusEvents].slice(0, MAX_STATUS_EVENTS),
  }));
}

export async function clearStatusEvents(): Promise<ActivityData> {
  return mutateActivity((data) => ({ ...data, statusEvents: [] }));
}
