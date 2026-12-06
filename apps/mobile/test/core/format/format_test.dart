import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/format/business_day.dart';
import 'package:agrisync/core/format/parse_decimal.dart';
import 'package:agrisync/l10n/generated/app_localizations_en.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';

void main() {
  // In the app, the localization delegates do this.
  setUpAll(initializeDateFormatting);

  final format = AppFormat(
    AppLocalizationsEn(),
    now: () => DateTime(2026, 12, 6),
  );

  test('quantities show only the decimals they have', () {
    expect(format.quantity(120, 'kg'), '120 kg');
    expect(format.quantity(120.0, 'kg'), '120 kg');
    expect(format.quantity(1250.5, 'kg'), '1,250.5 kg');
    expect(format.quantity(0.125, 'kg'), '0.125 kg');
  });

  test('money always shows 2 decimals', () {
    expect(format.money(1250), 'Rs. 1,250.00');
    expect(format.money(0.5), 'Rs. 0.50');
    expect(format.unitPrice(90, 'kg'), 'Rs. 90.00 per kg');
  });

  test('days leave out this year', () {
    expect(format.day(DateTime(2026, 12, 3)), 'Thu, 3 Dec');
    expect(format.day(DateTime(2027, 1, 4)), 'Mon, 4 Jan 2027');
  });

  test('timestamps show local time', () {
    final local = DateTime(2026, 12, 3, 14, 5);
    expect(format.timestamp(local.toUtc()), 'Thu, 3 Dec, 14:05');
  });

  group('calendar days', () {
    test('survive a round trip', () {
      for (final day in ['2026-11-23', '2026-01-01', '2028-02-29']) {
        expect(dayToApi(parseDay(day)), day);
      }
    });

    test('ignore the time', () {
      expect(dayToApi(DateTime(2026, 12, 3, 23, 59)), '2026-12-03');
    });

    test('refuse anything else', () {
      for (final value in ['', '2026-02-31', '2026-12-03T00:00:00Z']) {
        expect(() => parseDay(value), throwsFormatException, reason: value);
      }
    });
  });

  test('parseDecimal reads what a NumberField allows', () {
    expect(parseDecimal('80'), 80);
    expect(parseDecimal('80.'), 80);
    expect(parseDecimal('.5'), 0.5);
    expect(parseDecimal('12.345'), 12.345);
    expect(parseDecimal(''), isNull);
    expect(parseDecimal('.'), isNull);
  });
}
