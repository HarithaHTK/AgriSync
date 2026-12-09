import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter/widgets.dart';
import 'package:intl/intl.dart';

/// How quantities, money and dates look. Use it through `context.format`.
class AppFormat {
  AppFormat(this._l10n, {this._now = DateTime.now});

  final AppLocalizations _l10n;
  final DateTime Function() _now;

  String get _locale => _l10n.localeName;

  /// "1,250.5 kg", with up to 3 decimals.
  String quantity(num value, String unit) => _l10n.quantityWithUnit(
    quantity: NumberFormat('#,##0.###', _locale).format(value),
    unit: unit,
  );

  /// "Rs. 1,250.00".
  String money(num value) =>
      _l10n.money(amount: NumberFormat('#,##0.00', _locale).format(value));

  /// "Rs. 90.00 per kg".
  String unitPrice(num price, String unit) =>
      _l10n.pricePerUnit(price: money(price), unit: unit);

  /// A calendar day: "Thu, 3 Dec", or "Mon, 4 Jan 2027" in another year.
  String day(DateTime day) => DateFormat(
    day.year == _now().year ? 'EEE, d MMM' : 'EEE, d MMM y',
    _locale,
  ).format(day);

  /// A day where room is short, as under a chart's bars: "3 Dec".
  String shortDay(DateTime day) => DateFormat('d MMM', _locale).format(day);

  /// The day a moment fell on: "Today", "Yesterday" or as [day].
  String recentDay(DateTime moment) {
    final local = moment.toLocal();
    final now = _now();
    final on = DateTime(local.year, local.month, local.day);
    if (on == DateTime(now.year, now.month, now.day)) return _l10n.today;
    if (on == DateTime(now.year, now.month, now.day - 1)) {
      return _l10n.yesterday;
    }
    return day(local);
  }

  /// "14:05", in the phone's time zone.
  String time(DateTime moment) =>
      DateFormat.Hm(_locale).format(moment.toLocal());

  /// A moment, in the phone's time zone: "Thu, 3 Dec, 14:05".
  String timestamp(DateTime moment) {
    final local = moment.toLocal();
    return '${day(local)}, ${DateFormat.Hm(_locale).format(local)}';
  }
}

extension AppFormatContext on BuildContext {
  AppFormat get format => AppFormat(AppLocalizations.of(this));
}
