import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:material_ui/material_ui.dart';

/// Buyer, seller or supplier, each explained in one line. Nothing is chosen
/// until the person chooses.
class AccountTypeField extends StatelessWidget {
  const AccountTypeField({
    required this.value,
    required this.onChanged,
    this.enabled = true,
    super.key,
  });

  final AccountType? value;
  final ValueChanged<AccountType?> onChanged;
  final bool enabled;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final colors = context.colors;
    final options = [
      (AccountType.buyer, l10n.accountBuyer, l10n.accountBuyerHint),
      (AccountType.seller, l10n.accountSeller, l10n.accountSellerHint),
      (AccountType.supplier, l10n.accountSupplier, l10n.accountSupplierHint),
    ];
    return RadioGroup<AccountType>(
      groupValue: value,
      onChanged: onChanged,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: Space.sm,
        children: [
          Text(l10n.accountTypeQuestion, style: AppText.label),
          for (final (type, name, hint) in options)
            RadioListTile<AccountType>(
              value: type,
              enabled: enabled,
              title: Text(name, style: AppText.heading),
              subtitle: Text(
                hint,
                style: AppText.small.copyWith(color: colors.textMuted),
              ),
              contentPadding: const EdgeInsets.symmetric(horizontal: Space.sm),
              shape: RoundedRectangleBorder(
                borderRadius: Corners.control,
                side: BorderSide(
                  color: type == value ? colors.primary : colors.controlBorder,
                  width: type == value ? 2 : 1,
                ),
              ),
            ),
        ],
      ),
    );
  }
}
