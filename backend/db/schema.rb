# This file is auto-generated from the current state of the database. Instead
# of editing this file, please use the migrations feature of Active Record to
# incrementally modify your database, and then regenerate this schema definition.
#
# This file is the source Rails uses to define your schema when running `bin/rails
# db:schema:load`. When creating a new database, `bin/rails db:schema:load` tends to
# be faster and is potentially less error prone than running all of your
# migrations from scratch. Old migrations may fail to apply correctly if those
# migrations use external dependencies or application code.
#
# It's strongly recommended that you check this file into your version control system.

ActiveRecord::Schema[8.1].define(version: 2026_12_11_000004) do
  # These are extensions that must be enabled in order to support this database
  enable_extension "pg_catalog.plpgsql"

  create_table "game_runs", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.bigint "game_id", null: false
    t.uuid "player_session_id", null: false
    t.datetime "started_at", null: false
    t.datetime "finished_at"
    t.integer "validated_score"
    t.jsonb "stats", default: {}, null: false
    t.string "status", default: "started", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["game_id"], name: "index_game_runs_on_game_id"
    t.index ["player_session_id", "started_at"], name: "index_game_runs_on_player_session_id_and_started_at"
    t.index ["player_session_id"], name: "index_game_runs_on_player_session_id"
    t.check_constraint "status::text = ANY (ARRAY['started'::character varying, 'finished'::character varying, 'submitted'::character varying, 'rejected'::character varying]::text[])", name: "game_runs_status_check"
    t.check_constraint "validated_score IS NULL OR validated_score >= 0", name: "game_runs_score_check"
  end

  create_table "games", force: :cascade do |t|
    t.string "slug", null: false
    t.string "name", null: false
    t.text "description"
    t.string "thumbnail_url"
    t.string "status", default: "coming_soon", null: false
    t.integer "position", default: 0, null: false
    t.jsonb "config", default: {}, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["position"], name: "index_games_on_position"
    t.index ["slug"], name: "index_games_on_slug", unique: true
    t.check_constraint "status::text = ANY (ARRAY['available'::character varying, 'coming_soon'::character varying]::text[])", name: "games_status_check"
  end

  create_table "player_sessions", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.string "token_digest", null: false
    t.datetime "last_seen_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["token_digest"], name: "index_player_sessions_on_token_digest", unique: true
  end

  create_table "scores", force: :cascade do |t|
    t.bigint "game_id", null: false
    t.uuid "game_run_id", null: false
    t.string "player_name", null: false
    t.integer "score", null: false
    t.datetime "achieved_at", null: false
    t.uuid "session_identifier", null: false
    t.jsonb "stats", default: {}, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["game_id", "score", "achieved_at", "id"], name: "index_scores_leaderboard", order: { score: :desc }
    t.index ["game_id"], name: "index_scores_on_game_id"
    t.index ["game_run_id"], name: "index_scores_on_game_run_id", unique: true
    t.check_constraint "char_length(player_name::text) >= 1 AND char_length(player_name::text) <= 20", name: "scores_player_name_length"
    t.check_constraint "score >= 0", name: "scores_score_check"
  end

  add_foreign_key "game_runs", "games"
  add_foreign_key "game_runs", "player_sessions"
  add_foreign_key "scores", "game_runs"
  add_foreign_key "scores", "games"
end
