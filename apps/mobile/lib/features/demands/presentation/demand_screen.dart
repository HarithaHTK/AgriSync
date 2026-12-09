import 'dart:async';

import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/format/business_day.dart';
import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/core/widgets/action_scaffold.dart';
import 'package:agrisync/core/widgets/app_button.dart';
import 'package:agrisync/core/widgets/audience_field.dart';
import 'package:agrisync/core/widgets/demand_dates.dart';
import 'package:agrisync/core/widgets/detail_header.dart';
import 'package:agrisync/core/widgets/detail_row.dart';
import 'package:agrisync/core/widgets/fact_panel.dart';
import 'package:agrisync/core/widgets/form_errors.dart';
import 'package:agrisync/core/widgets/list_row.dart';
import 'package:agrisync/core/widgets/progress_line.dart';
import 'package:agrisync/core/widgets/publish_sheet.dart';
import 'package:agrisync/core/widgets/row_group.dart';
import 'package:agrisync/core/widgets/section.dart';
import 'package:agrisync/core/widgets/supply_status_chip.dart';
import 'package:agrisync/features/demands/application/demands_controller.dart';
import 'package:agrisync/features/demands/presentation/widgets/demand_loader.dart';
import 'package:agrisync/features/demands/presentation/widgets/demand_text.dart';
import 'package:agrisync/features/requests/application/received_controller.dart';
import 'package:agrisync/features/stock/application/incoming_controller.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// One demand: how far along it is, who is supplying, and whether others can
/// see it.
class DemandScreen extends StatelessWidget {
  const DemandScreen({required this.id, super.key});

  final String id;

  @override
  Widget build(BuildContext context) =>
      DemandLoader(id: id, builder: (context, demand) => _Demand(demand));
}

class _Demand extends ConsumerWidget {
  const _Demand(this.demand);

  final Demand demand;

  Future<void> _publish(BuildContext context, WidgetRef ref) async {
    final l10n = AppLocalizations.of(context);
    final messenger = ScaffoldMessenger.of(context);
    final controller = ref.read(demandControllerProvider.notifier);
    final visibleTo = await showPublishSheet(
      context,
      facts: [l10n.demandMarketFact(product: demand.product)],
      // The server's own choice when none is made.
      initial: {MarketRole.buyer, MarketRole.seller},
    );
    if (visibleTo == null) return;
    if (await controller.publish(demand.id, visibleTo)) {
      messenger.showSnackBar(SnackBar(content: Text(l10n.addedToMarket)));
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    final format = context.format;
    final send = ref.watch(demandControllerProvider);
    final posts = ref.watch(myPostsProvider);
    final supplies = ref.watch(demandSuppliesProvider(demand.id));
    // Left out if they can't be loaded; More shows them with the reason.
    final waiting = (ref.watch(receivedSupplyRequestsProvider).value ?? [])
        .where(
          (request) =>
              request.demandId == demand.id &&
              request.status == SupplyRequestStatus.pending,
        )
        .length;
    final post = posts.value
        ?.where((post) => post.demandId == demand.id)
        .firstOrNull;
    final filled =
        demand.status == DemandStatus.fulfilled ||
        demand.status == DemandStatus.over;
    final canPublish = posts.hasValue && post == null && !filled;
    final muted = AppText.small.copyWith(color: context.colors.textMuted);
    String quantity(num value) => format.quantity(value, demand.unit);
    String day(String value) => format.day(parseDay(value));

    return ActionScaffold(
      title: l10n.detailDemand,
      actions: [
        if (canPublish)
          AppButton.primary(
            label: l10n.addToMarket,
            busy: send.busy,
            onPressed: () => unawaited(_publish(context, ref)),
          ),
      ],
      children: [
        if (send.failure case final failure?) ...[
          FormErrors(messages: failure.messages(l10n)),
          const SizedBox(height: Space.lg),
        ],
        DetailHeader(
          title: demand.product,
          figure: quantity(demand.quantity),
          status: [demandStatusChip(l10n, demand.status)],
        ),
        const SizedBox(height: Space.lg),
        FactPanel(
          children: [
            DetailRow(
              label: l10n.neededLabel,
              value: demandWhen(context, demand),
            ),
            DetailRow(
              label: l10n.suppliedSoFarLabel,
              value: quantity(demand.supplied),
            ),
          ],
        ),
        const SizedBox(height: Space.lg),
        ProgressLine(
          label: l10n.arrangedOf(
            arranged: quantity(demand.committed),
            total: quantity(demand.quantity),
          ),
          value: demand.quantity == 0 ? 0 : demand.committed / demand.quantity,
        ),
        if (waiting > 0)
          Section(
            title: l10n.navReceived,
            children: [
              RowGroup(
                inset: false,
                children: [
                  ListRow(
                    title: l10n.requestsAwaitingYou(count: waiting),
                    onTap: () {
                      invalidateReceived(ref.invalidate);
                      unawaited(context.push('/received'));
                    },
                  ),
                ],
              ),
            ],
          ),
        if (supplies.hasError && !supplies.isLoading)
          Section(
            title: l10n.whoIsSupplying,
            children: [
              Text(l10n.suppliesFailed, style: muted),
              AppButton.secondary(
                label: l10n.tryAgain,
                onPressed: () =>
                    ref.invalidate(demandSuppliesProvider(demand.id)),
              ),
            ],
          )
        else if (supplies.value case final list? when list.isNotEmpty)
          Section(
            title: l10n.whoIsSupplying,
            children: [
              for (final supply in list)
                Padding(
                  padding: const EdgeInsets.only(bottom: Space.lg),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    spacing: Space.xs,
                    children: [
                      Text(
                        l10n.quantityFrom(
                          quantity: quantity(supply.quantity),
                          name: supply.supplierName,
                        ),
                        style: AppText.body,
                      ),
                      Text(day(supply.date), style: muted),
                      if (supply.unitPrice case final price?)
                        Text(
                          l10n.youPayPrice(
                            price: format.unitPrice(price, demand.unit),
                          ),
                          style: muted,
                        ),
                      supplyStatusChip(l10n, supply.status.toJson()),
                      if (supply.status == SupplyStatus.pending ||
                          supply.status == SupplyStatus.agreed)
                        AppButton.secondary(
                          label: l10n.receiveFrom(name: supply.supplierName),
                          onPressed: () {
                            // The supply may be newer than the list.
                            ref.invalidate(deliveriesProvider);
                            unawaited(context.push('/incoming/${supply.id}'));
                          },
                        ),
                    ],
                  ),
                ),
            ],
          ),
        if (demand.portions.isNotEmpty)
          Section(
            title: l10n.portionsTitle,
            children: [
              for (final portion in demand.portions)
                DetailRow(
                  label: day(portion.dueDate),
                  value: l10n.arrangedOf(
                    arranged: quantity(portion.committed),
                    total: quantity(portion.quantity),
                  ),
                ),
            ],
          ),
        Section(
          title: l10n.marketTitle,
          children: [
            if (posts.hasError && !posts.isLoading) ...[
              FormErrors(
                messages: AppFailure.from(posts.error!).messages(l10n),
              ),
              AppButton.secondary(
                label: l10n.tryAgain,
                onPressed: () => ref.invalidate(myPostsProvider),
              ),
            ] else if (post != null)
              Text(
                post.status == FeedPostStatus.open
                    ? l10n.onMarketFor(
                        audience: [
                          for (final role in post.visibleTo)
                            marketRoleLabel(l10n, role),
                        ].join(', '),
                      )
                    : l10n.demandClosedOnMarket,
                style: muted,
              )
            else if (canPublish)
              Text(l10n.demandNotOnMarket, style: muted),
          ],
        ),
        if (demand.notes case final notes? when notes.isNotEmpty)
          Section(
            title: l10n.notesLabel,
            children: [Text(notes, style: AppText.body)],
          ),
      ],
    );
  }
}
