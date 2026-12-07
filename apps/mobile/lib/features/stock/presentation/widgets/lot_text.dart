import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/widgets/status_chip.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';

/// Where a lot stands, as the server works it out.
StatusChip lotStateChip(AppLocalizations l10n, StockLotState state) {
  final (label, tone) = switch (state) {
    StockLotState.awaitingInspection => (
      l10n.lotAwaitingInspection,
      StatusTone.neutral,
    ),
    StockLotState.fresh => (l10n.qualityGood, StatusTone.success),
    StockLotState.expiring => (l10n.lotUseSoon, StatusTone.warning),
    StockLotState.extra => (l10n.lotExtra, StatusTone.info),
    StockLotState.expired => (l10n.lotPastBestBefore, StatusTone.danger),
    StockLotState.depleted => (l10n.lotUsedUp, StatusTone.neutral),
    _ => (state.toJson(), StatusTone.neutral),
  };
  return StatusChip(label: label, tone: tone);
}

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
