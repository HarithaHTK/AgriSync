import 'package:intl/intl.dart';

/// "Thu, 3 Dec", or "Thu, 3 Dec 2026" when it isn't this year.
///
/// [day] is a calendar day. Its time and time zone are ignored.
String formatDay(DateTime day, {required String locale, DateTime? now}) {
  final thisYear = (now ?? DateTime.now()).year;
  final pattern = day.year == thisYear ? 'EEE, d MMM' : 'EEE, d MMM y';
  return DateFormat(pattern, locale).format(day);
}
