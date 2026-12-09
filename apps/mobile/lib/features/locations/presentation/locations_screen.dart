import 'dart:async';

import 'package:agrisync/app/destinations.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/widgets/action_bar.dart';
import 'package:agrisync/core/widgets/app_button.dart';
import 'package:agrisync/core/widgets/async_list.dart';
import 'package:agrisync/core/widgets/list_row.dart';
import 'package:agrisync/core/widgets/message_state.dart';
import 'package:agrisync/core/widgets/status_chip.dart';
import 'package:agrisync/features/locations/application/locations_controller.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// Your saved places: farms, shops and stores. The default one is first and
/// is the place Home's weather shows.
class LocationsScreen extends ConsumerWidget {
  const LocationsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(l10n.navLocations)),
      body: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Expanded(
            child: AsyncList<UserLocation>(
              value: ref.watch(locationsProvider),
              onRefresh: () => ref.refresh(locationsProvider.future),
              empty: EmptyState(
                icon: Destination.locations.icon,
                message: l10n.locationsEmpty,
              ),
              itemBuilder: _row,
            ),
          ),
          ActionBar(
            actions: [
              AppButton.primary(
                label: l10n.addLocation,
                onPressed: () => unawaited(context.push('/locations/new')),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _row(BuildContext context, UserLocation location) {
    final l10n = AppLocalizations.of(context);
    return ListRow(
      title: location.name,
      status: location.isDefault
          ? StatusChip(label: l10n.locationDefault, tone: StatusTone.success)
          : null,
      lines: [location.address],
      onTap: () => unawaited(context.push('/locations/${location.id}')),
    );
  }
}
