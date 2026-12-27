module Scores
  # Turns raw input into a safe display name and reports why it is unacceptable, using stable codes
  # (the frontend translates them). Output is plain text; React escapes it on render.
  class NameSanitizer
    Result = Struct.new(:name, :errors, keyword_init: true) do
      def valid? = errors.empty?
    end

    def self.call(raw)
      name = raw.to_s.unicode_normalize(:nfc)
      name = name.gsub(/[\p{C}\p{Zl}\p{Zp}]/, " ") # control/format/line-separator chars
      name = name.gsub(/\s+/, " ").strip

      errors = []
      errors << "blank" if name.empty?
      errors << "too_long" if name.length > Score::NAME_MAX
      errors << "invalid_characters" if name.match?(/[<>]/)
      Result.new(name: name, errors: errors)
    rescue ArgumentError, Encoding::UndefinedConversionError
      Result.new(name: "", errors: ["invalid_characters"])
    end
  end
end
