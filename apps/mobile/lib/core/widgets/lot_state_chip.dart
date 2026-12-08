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
