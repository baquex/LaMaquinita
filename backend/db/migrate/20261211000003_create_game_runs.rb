class CreateGameRuns < ActiveRecord::Migration[8.1]
  def change
    # One row per "Start New Game". It anchors score validation: the server knows when the run began
    # and which session owns it, so a score can only be submitted once, by its owner, for a real run.
    create_table :game_runs, id: :uuid do |t|
      t.references :game, null: false, foreign_key: true
      t.references :player_session, null: false, foreign_key: true, type: :uuid
      t.datetime :started_at, null: false
      t.datetime :finished_at
      t.integer :validated_score
      t.jsonb :stats, null: false, default: {}
      t.string :status, null: false, default: "started"
      t.timestamps
    end

    add_index :game_runs, %i[player_session_id started_at]
    add_check_constraint :game_runs, "status IN ('started', 'finished', 'submitted', 'rejected')", name: "game_runs_status_check"
    add_check_constraint :game_runs, "validated_score IS NULL OR validated_score >= 0", name: "game_runs_score_check"
  end
end
