import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/widgets/status_chip.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';

/// A request's status, from the value the API sends. The same for supply
/// requests and requests on offers. A value this version doesn't know is shown
/// as it is.
StatusChip requestStatusChip(AppLocalizations l10n, String status) {
  final (label, tone) = switch (status) {
    'PENDING' => (l10n.requestAwaitingReview, StatusTone.warning),
    'ACCEPTED' => (l10n.requestAccepted, StatusTone.success),
    'REJECTED' => (l10n.requestRejected, StatusTone.danger),
    'WITHDRAWN' => (l10n.requestWithdrawn, StatusTone.neutral),
    'CANCELLED' => (l10n.requestCancelled, StatusTone.neutral),
    _ => (status, StatusTone.neutral),
  };
  return StatusChip(label: label, tone: tone);
}
