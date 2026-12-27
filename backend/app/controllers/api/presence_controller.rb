module Api
  # See Presence. Unauthenticated on purpose: it carries no data and nothing in the server depends on it.
  class PresenceController < BaseController
    def show
      render_data({ stale: Presence.stale?, idle_seconds: Presence.idle_seconds.round(1) })
    end

    def create
      Presence.ping!
      head :no_content
    end

    def bye
      Presence.bye!
      head :no_content
    end
  end
end
