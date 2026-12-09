import 'dart:async';

import 'package:agrisync/app/destinations.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/widgets/action_bar.dart';
import 'package:agrisync/core/widgets/app_button.dart';
import 'package:agrisync/core/widgets/async_list.dart';
import 'package:agrisync/core/widgets/demand_dates.dart';
import 'package:agrisync/core/widgets/list_row.dart';
import 'package:agrisync/core/widgets/main_app_bar.dart';
import 'package:agrisync/core/widgets/message_state.dart';
import 'package:agrisync/features/demands/application/demands_controller.dart';
import 'package:agrisync/features/demands/presentation/widgets/demand_text.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// What you need, and how much of it is arranged.
class DemandsScreen extends ConsumerWidget {
  const DemandsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    return Scaffold(
      appBar: MainAppBar(title: l10n.navDemands),
      body: Column(
        children: [
          Expanded(
            child: AsyncList<Demand>(
              value: ref.watch(demandsProvider),
              onRefresh: () => ref.refresh(demandsProvider.future),
              empty: EmptyState(
                icon: Destination.demands.icon,
                message: l10n.demandsEmpty,
              ),
              itemBuilder: _row,
            ),
          ),
          ActionBar(
            actions: [
              AppButton.primary(
                label: l10n.newDemand,
                onPressed: () => unawaited(context.push('/demands/new')),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _row(BuildContext context, Demand demand) {
    final l10n = AppLocalizations.of(context);
    String quantity(num value) => context.format.quantity(value, demand.unit);
    return ListRow(
      title: demand.product,
      status: demandStatusChip(l10n, demand.status),
      fact: l10n.demandNeed(
        quantity: quantity(demand.quantity),
        when: demandWhen(context, demand),
      ),
      lines: [
        l10n.arrangedOf(
          arranged: quantity(demand.committed),
          total: quantity(demand.quantity),
        ),
      ],
      onTap: () => unawaited(context.push('/demands/${demand.id}')),
    );
  }
}
