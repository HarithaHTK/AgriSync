/// The API sends calendar days as `2026-11-23`. In the app they are a
/// [DateTime] at midnight whose time zone means nothing: never call `toUtc`
/// or `toLocal` on one, or the day can change.
library;

final _pattern = RegExp(r'^(\d{4})-(\d{2})-(\d{2})$');

/// Reads a calendar day from the API.
DateTime parseDay(String value) {
  final match = _pattern.firstMatch(value);
  if (match == null) throw FormatException('Not a calendar day', value);
  final [year, month, day] = [
    for (var i = 1; i <= 3; i++) int.parse(match.group(i)!),
  ];
  final result = DateTime(year, month, day);
  // DateTime turns 31 February into 3 March.
  if (result.month != month || result.day != day) {
    throw FormatException('No such day', value);
  }
  return result;
}

/// Writes a calendar day for the API.
String dayToApi(DateTime day) {
  String pad(int n, int width) => n.toString().padLeft(width, '0');
  return '${pad(day.year, 4)}-${pad(day.month, 2)}-${pad(day.day, 2)}';
}
