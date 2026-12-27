module Api
  # Shared behaviour for all API endpoints: JSON envelope, stable error codes
  # (translated by the frontend, never shown raw) and bearer-token auth.
  class BaseController < ApplicationController
    rescue_from ActiveRecord::RecordNotFound do
      render_error("not_found", status: :not_found)
    end
    rescue_from ActionController::ParameterMissing do |e|
      render_error("bad_request", status: :bad_request, details: { param: [e.param.to_s] })
    end

    private

    def render_data(data, status: :ok)
      render json: { data: data }, status: status
    end

    def render_error(code, status:, details: {})
      render json: { error: { code: code, message_key: "errors.#{code}", details: details } }, status: status
    end

    def find_game
      Game.find_by!(slug: params[:game_slug] || params[:slug])
    end

    # Raw JSON body values (Integers stay Integers, so floats/strings are rejected by the validators).
    def json_body
      request.request_parameters
    end

    def current_session
      @current_session ||= PlayerSession.authenticate(bearer_token)
    end

    def authenticate_session!
      render_error("unauthorized", status: :unauthorized) unless current_session
    end

    def bearer_token
      request.authorization.to_s[/\ABearer (.+)\z/, 1]
    end
  end
end
