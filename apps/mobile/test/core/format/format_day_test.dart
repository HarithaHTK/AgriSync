import 'package:agrisync/core/format/format_day.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';

void main() {
  // In the app, the localization delegates do this.
  setUpAll(initializeDateFormatting);

  final now = DateTime(2026, 12, 6);

  test('leaves out this year', () {
    final day = DateTime(2026, 12, 3);
    expect(formatDay(day, locale: 'en', now: now), 'Thu, 3 Dec');
  });

  test('shows any other year', () {
    final day = DateTime(2027, 1, 4);
    expect(formatDay(day, locale: 'en', now: now), 'Mon, 4 Jan 2027');
  });
}
