import 'dart:async';

import 'package:agrisync/app/destinations.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/format/business_day.dart';
import 'package:agrisync/core/widgets/action_bar.dart';
import 'package:agrisync/core/widgets/app_button.dart';
import 'package:agrisync/core/widgets/async_list.dart';
import 'package:agrisync/core/widgets/crop_text.dart';
import 'package:agrisync/core/widgets/list_row.dart';
import 'package:agrisync/core/widgets/main_app_bar.dart';
import 'package:agrisync/core/widgets/message_state.dart';
import 'package:agrisync/features/produce_plans/application/produce_plans_controller.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// A supplier's crops.
class ProduceScreen extends ConsumerWidget {
  const ProduceScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    return Scaffold(
      appBar: MainAppBar(title: l10n.navProduce),
      body: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Expanded(
            child: AsyncList<ProducePlan>(
              value: ref.watch(producePlansProvider),
              onRefresh: () => ref.refresh(producePlansProvider.future),
              empty: EmptyState(
                icon: Destination.produce.icon,
                message: l10n.produceEmpty,
              ),
              itemBuilder: _row,
            ),
          ),
          ActionBar(
            actions: [
              AppButton.primary(
                label: l10n.addCrop,
                onPressed: () => unawaited(context.push('/produce/new')),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _row(BuildContext context, ProducePlan plan) {
    final l10n = AppLocalizations.of(context);
    final format = context.format;
    final harvested = plan.harvestedQuantity;
    final harvestedAt = plan.harvestedAt;
    return ListRow(
      title: plan.product,
      // A broken promise to a buyer matters more than the status.
      status: cropRiskChip(l10n, plan) ?? cropStatusChip(l10n, plan.status),
      fact: harvested == null
          ? l10n.quantityExpected(
              quantity: format.quantity(plan.expectedQuantity, plan.unit),
            )
          : l10n.quantityHarvested(
              quantity: format.quantity(harvested, plan.unit),
            ),
      lines: [
        if (harvestedAt == null)
          l10n.harvestOn(when: harvestWindow(context, plan))
        else
          l10n.harvestedOn(day: format.day(parseDay(harvestedAt))),
      ],
      onTap: () => unawaited(context.push('/produce/${plan.id}')),
    );
  }
}
