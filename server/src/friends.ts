/**
 * The friend graph and presence, kept in server memory beside sessions and rooms.
 *
 * A player is identified by the stable friend code their device stores, not by
 * the throwaway session id, so a friendship and its pending request survive a
 * refresh and a new session. Presence is one flag per open socket: a member is
 * online while at least one socket is registered, and `activity` says what they
 * are playing right now.
 */

const CODE_PATTERN = /^[A-Z0-9]{4,8}$/

export function normalizeFriendCode(input: unknown): string {
  const code = String(input ?? '')
    .trim()
    .toUpperCase()
  if (!CODE_PATTERN.test(code)) throw new Error('A friend code is 4–8 letters or numbers.')
  return code
}

interface Member {
  code: string
  name: string
  color: string
  sockets: Set<string>
  activity: string | null
  lastSeen: number
}

export interface FriendView {
  code: string
  name: string
  color: string
  online: boolean
  activity: string | null
  lastSeen: number
  since: number
}

export interface FriendRequestView {
  code: string
  name: string
  color: string
  at: number
}

export interface FriendListView {
  me: { code: string; name: string; color: string }
  friends: FriendView[]
  incoming: FriendRequestView[]
  outgoing: FriendRequestView[]
}

const members = new Map<string, Member>()
/** code -> (friend code -> when they became friends) */
const edges = new Map<string, Map<string, number>>()
/** recipient code -> (sender code -> when the request arrived) */
const inbox = new Map<string, Map<string, number>>()

let notify: (code: string) => void = () => undefined

/** Pushes a fresh snapshot to one code's sockets — wired up in index.ts. */
export function setFriendNotifier(fn: (code: string) => void): void {
  notify = fn
}

function memberOf(code: string): Member {
  let member = members.get(code)
  if (!member) {
    member = {
      code,
      name: `Player ${code.slice(-2)}`,
      color: 'emerald',
      sockets: new Set(),
      activity: null,
      lastSeen: Date.now(),
    }
    members.set(code, member)
  }
  return member
}

function edgeOf(code: string): Map<string, number> {
  let list = edges.get(code)
  if (!list) {
    list = new Map()
    edges.set(code, list)
  }
  return list
}

function inboxOf(code: string): Map<string, number> {
  let list = inbox.get(code)
  if (!list) {
    list = new Map()
    inbox.set(code, list)
  }
  return list
}

function friendCodes(code: string): string[] {
  return [...(edges.get(code)?.keys() ?? [])]
}

/** Sends the changed code its own view, plus every friend whose view changed. */
function broadcast(code: string): void {
  notify(code)
  for (const friend of friendCodes(code)) notify(friend)
}

export function isFriend(code: string, other: string): boolean {
  return edges.get(code)?.has(other) === true
}

/** Every live socket a code is connected with, used to deliver room invites. */
export function friendSockets(code: string): string[] {
  return [...(members.get(code)?.sockets ?? [])]
}

export function registerFriendSocket(code: string, socketId: string, name?: string, color?: string): Member {
  const member = memberOf(code)
  if (name?.trim()) member.name = name.trim().slice(0, 20)
  if (color?.trim()) member.color = color.trim()
  member.sockets.add(socketId)
  member.lastSeen = Date.now()
  broadcast(code)
  return member
}

export function unregisterFriendSocket(code: string, socketId: string): void {
  const member = members.get(code)
  if (!member) return
  member.sockets.delete(socketId)
  member.lastSeen = Date.now()
  if (member.sockets.size === 0) member.activity = null
  broadcast(code)
}

/** What this member is playing, shown to their friends. */
export function setMemberActivity(code: string, activity: string | null): void {
  const member = members.get(code)
  if (!member) return
  if (member.activity === activity) return
  member.activity = activity
  for (const friend of friendCodes(code)) notify(friend)
}

function requestView(code: string, at: number): FriendRequestView {
  const member = memberOf(code)
  return { code, name: member.name, color: member.color, at }
}

function friendView(code: string, since: number): FriendView {
  const member = memberOf(code)
  return {
    code,
    name: member.name,
    color: member.color,
    online: member.sockets.size > 0,
    activity: member.activity,
    lastSeen: member.lastSeen,
    since,
  }
}

export function friendSnapshotFor(code: string): FriendListView {
  const me = memberOf(code)
  const friends = [...edgeOf(code).entries()]
    .map(([friendCode, since]) => friendView(friendCode, since))
    .sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name))

  const incoming = [...inboxOf(code).entries()]
    .map(([from, at]) => requestView(from, at))
    .sort((a, b) => a.at - b.at)

  const outgoing: FriendRequestView[] = []
  for (const [target, box] of inbox) {
    const at = box.get(code)
    if (at !== undefined) outgoing.push(requestView(target, at))
  }
  outgoing.sort((a, b) => a.at - b.at)

  return {
    me: { code: me.code, name: me.name, color: me.color },
    friends,
    incoming,
    outgoing,
  }
}

/**
 * Adds a request, or accepts immediately when the other side already asked.
 * Nothing is mutual until the other player accepts.
 */
export function sendFriendRequest(fromCode: string, toInput: unknown): { accepted: boolean; code: string } {
  const to = normalizeFriendCode(toInput)
  if (to === fromCode) throw new Error('That is your own friend code — share it instead.')
  memberOf(fromCode)
  memberOf(to)
  if (isFriend(fromCode, to)) throw new Error('You are already friends.')

  if (inboxOf(fromCode).has(to)) {
    acceptFriendRequest(fromCode, to)
    return { accepted: true, code: to }
  }
  if (inboxOf(to).has(fromCode)) throw new Error('You already sent that request — waiting for them to accept.')

  inboxOf(to).set(fromCode, Date.now())
  broadcast(to)
  broadcast(fromCode)
  return { accepted: false, code: to }
}

export function acceptFriendRequest(code: string, fromInput: unknown): string {
  const from = normalizeFriendCode(fromInput)
  const box = inboxOf(code)
  const at = box.get(from)
  if (at === undefined) throw new Error('That request is no longer waiting.')
  box.delete(from)

  const now = Date.now()
  edgeOf(code).set(from, now)
  edgeOf(from).set(code, now)
  inboxOf(from).delete(code)

  broadcast(code)
  broadcast(from)
  return from
}

export function declineFriendRequest(code: string, fromInput: unknown): string {
  const from = normalizeFriendCode(fromInput)
  const box = inboxOf(code)
  if (!box.delete(from)) throw new Error('That request is no longer waiting.')
  broadcast(code)
  broadcast(from)
  return from
}

export function cancelFriendRequest(code: string, toInput: unknown): string {
  const to = normalizeFriendCode(toInput)
  const box = inboxOf(to)
  if (!box.delete(code)) throw new Error('That request is no longer waiting.')
  broadcast(code)
  broadcast(to)
  return to
}

export function removeFriend(code: string, otherInput: unknown): string {
  const other = normalizeFriendCode(otherInput)
  const removed = edgeOf(code).delete(other)
  edgeOf(other).delete(code)
  if (!removed) throw new Error('They are not on your friends list.')
  broadcast(code)
  broadcast(other)
  return other
}

/** Test/debug hook: the whole graph, without socket internals. */
export function friendStats(): { members: number; pairs: number; pending: number } {
  let pairs = 0
  for (const list of edges.values()) pairs += list.size
  let pending = 0
  for (const list of inbox.values()) pending += list.size
  return { members: members.size, pairs: pairs / 2, pending }
}
