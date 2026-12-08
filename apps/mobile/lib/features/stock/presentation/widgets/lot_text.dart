import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';

/// The quality choices of an inspection, best first.
const List<InspectStockLotRequestQuality> lotQualities = [
  InspectStockLotRequestQuality.excellent,
  InspectStockLotRequestQuality.good,
  InspectStockLotRequestQuality.fair,
  InspectStockLotRequestQuality.poor,
];

/// A quality in words, from the value the API sends.
String qualityLabel(AppLocalizations l10n, String quality) => switch (quality) {
  'EXCELLENT' => l10n.qualityExcellent,
  'GOOD' => l10n.qualityGood,
  'FAIR' => l10n.qualityFair,
  'POOR' => l10n.qualityPoor,
  _ => quality,
};

/// What happened to stock taken out of a lot.
String releaseLabel(AppLocalizations l10n, StockReleaseKind kind) =>
    switch (kind) {
      StockReleaseKind.used => l10n.releaseUsed,
      StockReleaseKind.discarded => l10n.releaseDiscarded,
      StockReleaseKind.market => l10n.releaseMarket,
      _ => kind.toJson(),
    };
