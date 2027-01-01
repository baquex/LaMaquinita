module Scores
  module Validators
    class Tetris < Base
      # Mirrors frontend/src/games/tetris/config.ts. Override per game via games.config.
      GAME_DEFAULTS = {
        "max_score" => 10_000_000,
        "lines_per_level" => 10,
        "max_level" => 15,
        "min_points_per_line" => 100,        # singles at level 1
        "max_points_per_line" => 200,        # four lines at once: 800 / 4, times the level
        "max_drop_points_per_piece" => 40,   # hard drop from top to bottom: 20 rows * 2
        "board_cells" => 240,                # 10 columns * (20 visible + 4 hidden rows)
        "max_pieces_per_second" => 6
      }.freeze

      CELLS_PER_PIECE = 4
      CELLS_PER_LINE = 10

      private

      def check_game_rules
        level = int_stat("level")
        lines = int_stat("lines")
        tetrises = int_stat("tetrises")
        pieces = int_stat("pieces")
        seconds = int_stat("timeSeconds")
        return if [level, lines, tetrises, pieces, seconds].any?(&:nil?)

        # Every settled block is either still on the board or went away in a cleared line.
        cells_left = pieces * CELLS_PER_PIECE - lines * CELLS_PER_LINE

        fail!("stats_inconsistent") unless level == level_at(lines)
        fail!("stats_inconsistent") unless cells_left.between?(0, cfg("board_cells"))
        fail!("stats_inconsistent") if tetrises * 4 > lines
        fail!("stats_inconsistent") if seconds > elapsed + cfg("clock_tolerance_seconds")
        fail!("score_inconsistent") unless @score.between?(lines * cfg("min_points_per_line"), max_points(lines, pieces))
        fail!("score_too_fast") if pieces > cfg("max_pieces_per_second") * (elapsed + cfg("clock_tolerance_seconds"))
      end

      def level_at(lines) = [lines / cfg("lines_per_level") + 1, cfg("max_level")].min

      # Every line worth the maximum at the level it was cleared in, plus a full-height hard drop for every piece
      # (one more than settled: the last one may have been falling when the game ended).
      def max_points(lines, pieces)
        per_level = cfg("lines_per_level")
        below_max = (1...cfg("max_level")).sum do |level|
          level * (lines - (level - 1) * per_level).clamp(0, per_level)
        end
        at_max = cfg("max_level") * [lines - (cfg("max_level") - 1) * per_level, 0].max
        (below_max + at_max) * cfg("max_points_per_line") + (pieces + 1) * cfg("max_drop_points_per_piece")
      end
    end
  end
end
