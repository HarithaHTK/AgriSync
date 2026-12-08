import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/widgets/status_chip.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';

/// Where a supplier's part of an order stands, in words, from the value the
/// API sends.
String pieceStatusLabel(AppLocalizations l10n, String status) =>
    switch (status) {
      'PENDING' => l10n.piecePending,
      'CONFIRMED' => l10n.pieceConfirmed,
      'RECEIVED' => l10n.pieceReceived,
      'CANCELLED' => l10n.requestCancelled,
      _ => status,
    };

StatusChip pieceStatusChip(AppLocalizations l10n, String status) => StatusChip(
  label: pieceStatusLabel(l10n, status),
  tone: switch (status) {
    'CONFIRMED' => StatusTone.info,
    'RECEIVED' => StatusTone.success,
    'CANCELLED' => StatusTone.danger,
    _ => StatusTone.neutral,
  },
);
