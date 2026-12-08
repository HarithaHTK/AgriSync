import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:material_ui/material_ui.dart';

/// Everyone who can be shown something on the market.
const List<MarketRole> marketRoles = [
  MarketRole.buyer,
  MarketRole.seller,
  MarketRole.supplier,
];

/// Ticks for who sees something on the market.
class AudienceField extends StatelessWidget {
  const AudienceField({
    required this.value,
    required this.onChanged,
    this.enabled = true,
    super.key,
  });

  final Set<MarketRole> value;
  final ValueChanged<Set<MarketRole>> onChanged;
  final bool enabled;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(l10n.whoCanSeeIt, style: AppText.label),
        for (final role in marketRoles)
          CheckboxListTile(
            value: value.contains(role),
            enabled: enabled,
            contentPadding: EdgeInsets.zero,
            controlAffinity: ListTileControlAffinity.leading,
            title: Text(marketRoleLabel(l10n, role), style: AppText.body),
            onChanged: (ticked) => onChanged(
              (ticked ?? false) ? {...value, role} : value.difference({role}),
            ),
          ),
      ],
    );
  }
}

/// "Buyers", or the API's word for a kind of account added since.
String marketRoleLabel(AppLocalizations l10n, MarketRole role) =>
    switch (role) {
      MarketRole.buyer => l10n.audienceBuyers,
      MarketRole.seller => l10n.audienceSellers,
      MarketRole.supplier => l10n.audienceSuppliers,
      _ => role.toJson(),
    };
