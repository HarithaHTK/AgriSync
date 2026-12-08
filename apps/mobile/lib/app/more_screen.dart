import 'dart:async';

import 'package:agrisync/app/destinations.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/widgets/list_heading.dart';
import 'package:agrisync/core/widgets/list_row.dart';
import 'package:agrisync/core/widgets/main_app_bar.dart';
import 'package:agrisync/core/widgets/row_group.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// Everything the tabs don't hold, grouped by what it's for.
class MoreScreen extends StatelessWidget {
  const MoreScreen({required this.items, super.key});

  final List<Destination> items;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final groups = {
      l10n.moreRequests: [Destination.received, Destination.requests],
      l10n.moreSelling: [
        Destination.offers,
        Destination.stocks,
        Destination.orders,
      ],
      l10n.moreSettings: [
        Destination.notificationSettings,
        Destination.locations,
        Destination.profile,
      ],
    };
    return Scaffold(
      appBar: MainAppBar(title: Destination.more.label(l10n)),
      body: ListView(
        padding: const EdgeInsets.only(bottom: Space.lg),
        children: [
          for (final MapEntry(key: title, value: group) in groups.entries) ...[
            ListHeading(title),
            RowGroup(
              children: [
                // Only what this kind of account has.
                for (final item in group.where(items.contains))
                  ListRow(
                    title: item.label(l10n),
                    icon: item.icon,
                    onTap: () => unawaited(context.push(item.path)),
                  ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}
