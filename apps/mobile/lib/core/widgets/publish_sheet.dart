import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/core/widgets/app_button.dart';
import 'package:agrisync/core/widgets/audience_field.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:material_ui/material_ui.dart';

/// Asks who should see something before it goes on the market, starting with
/// [initial] ticked. Null if the person backed out.
Future<List<MarketRole>?> showPublishSheet(
  BuildContext context, {
  required List<String> facts,
  Set<MarketRole>? initial,
}) => showModalBottomSheet<List<MarketRole>>(
  context: context,
  useRootNavigator: true,
  isScrollControlled: true,
  useSafeArea: true,
  builder: (context) => _PublishSheet(facts, initial),
);

class _PublishSheet extends StatefulWidget {
  const _PublishSheet(this.facts, this.initial);

  final List<String> facts;
  final Set<MarketRole>? initial;

  @override
  State<_PublishSheet> createState() => _PublishSheetState();
}

class _PublishSheetState extends State<_PublishSheet> {
  late var _audience = widget.initial ?? marketRoles.toSet();

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(
          Space.screen,
          Space.xl,
          Space.screen,
          Space.lg,
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(l10n.addToMarketTitle, style: AppText.title),
            for (final fact in widget.facts)
              Padding(
                padding: const EdgeInsets.only(top: Space.md),
                child: Text(fact, style: AppText.body),
              ),
            const SizedBox(height: Space.lg),
            AudienceField(
              value: _audience,
              onChanged: (audience) => setState(() => _audience = audience),
            ),
            const SizedBox(height: Space.lg),
            AppButton.primary(
              label: l10n.addToMarket,
              onPressed: _audience.isEmpty
                  ? null
                  : () => Navigator.pop(context, [
                      for (final role in marketRoles)
                        if (_audience.contains(role)) role,
                    ]),
            ),
            const SizedBox(height: Space.sm),
            TextButton(
              onPressed: () => Navigator.pop(context),
              child: Text(l10n.notNow),
            ),
          ],
        ),
      ),
    );
  }
}
