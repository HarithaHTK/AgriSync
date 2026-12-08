import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/widgets/status_chip.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';

/// Where a supply on a demand stands, from the value the API sends.
StatusChip supplyStatusChip(AppLocalizations l10n, String status) {
  final (label, tone) = switch (status) {
    'PENDING' => (l10n.supplyPending, StatusTone.neutral),
    'AGREED' => (l10n.supplyAgreed, StatusTone.info),
    'SUPPLIED' => (l10n.supplySupplied, StatusTone.success),
    'CANCELLED' => (l10n.requestCancelled, StatusTone.danger),
    _ => (status, StatusTone.neutral),
  };
  return StatusChip(label: label, tone: tone);
}
