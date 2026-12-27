# Tracks whether a browser tab is still open, for the single-machine "play" launcher
# (scripts/play.*): the page sends a heartbeat every few seconds (only when built with
# VITE_PRESENCE_HEARTBEAT=true) and a "bye" when it is closed. The launcher polls `stale?`
# and stops the stack when it turns true. Nothing in the server acts on it.
#
# State is in memory, so it assumes a single Rails process (the local stack runs one Puma process).
module Presence
  # After a "bye" (tab closed) wait this long for a new heartbeat, so a page reload doesn't count.
  CLOSE_GRACE_SECONDS = 8
  # With no heartbeat at all (browser killed, laptop asleep, tab throttled in the background).
  TIMEOUT_SECONDS = 90

  @mutex = Mutex.new
  @last_ping = nil
  @closing = false

  class << self
    def ping!
      @mutex.synchronize { @last_ping = now; @closing = false }
    end

    def bye!
      @mutex.synchronize { @last_ping ||= now; @closing = true }
    end

    # Seconds since the last heartbeat, counted from boot until the first one arrives.
    def idle_seconds
      @mutex.synchronize { now - (@last_ping || BOOTED_AT) }
    end

    def stale?
      @mutex.synchronize do
        idle = now - (@last_ping || BOOTED_AT)
        idle > TIMEOUT_SECONDS || (@closing && idle > CLOSE_GRACE_SECONDS)
      end
    end

    def reset!
      @mutex.synchronize { @last_ping = nil; @closing = false }
    end

    private

    def now = Process.clock_gettime(Process::CLOCK_MONOTONIC)
  end

  BOOTED_AT = Process.clock_gettime(Process::CLOCK_MONOTONIC)
end
