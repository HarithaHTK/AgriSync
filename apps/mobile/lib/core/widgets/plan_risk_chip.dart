import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/widgets/status_chip.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';

/// A deal on a crop in trouble, from the value the API sends.
StatusChip planRiskChip(AppLocalizations l10n, String risk) => StatusChip(
  label: switch (risk) {
    'FAILED' => l10n.cropFailed,
    'SHORTFALL' => l10n.harvestShort,
    _ => l10n.dealAtRisk,
  },
  tone: StatusTone.danger,
);
