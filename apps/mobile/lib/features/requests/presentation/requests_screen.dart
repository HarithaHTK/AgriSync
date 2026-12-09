import 'dart:async';

import 'package:agrisync/app/destinations.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/format/business_day.dart';
import 'package:agrisync/core/widgets/async_list.dart';
import 'package:agrisync/core/widgets/list_row.dart';
import 'package:agrisync/core/widgets/message_state.dart';
import 'package:agrisync/core/widgets/request_status_chip.dart';
import 'package:agrisync/features/requests/application/request_entry.dart';
import 'package:agrisync/features/requests/application/requests_controller.dart';
import 'package:agrisync/features/requests/presentation/widgets/request_text.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// Every request you've sent, and where it stands.
class RequestsScreen extends ConsumerStatefulWidget {
  const RequestsScreen({super.key});

  @override
  ConsumerState<RequestsScreen> createState() => _RequestsScreenState();
}

class _RequestsScreenState extends ConsumerState<RequestsScreen> {
  @override
  void initState() {
    super.initState();
    // Others answer requests, so ask again each time the screen is opened.
    // After this frame: Home may be listening, and can't be rebuilt while
    // this screen is being built.
    unawaited(
      Future.microtask(() {
        if (!mounted) return;
        ref
          ..invalidate(mySupplyRequestsProvider)
          ..invalidate(myOfferRequestsProvider);
      }),
    );
  }

  Future<Object?> _refresh() {
    ref
      ..invalidate(mySupplyRequestsProvider)
      ..invalidate(myOfferRequestsProvider);
    return ref.read(myRequestsProvider.future);
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(l10n.navRequests)),
      body: AsyncList<RequestEntry>(
        value: ref.watch(myRequestsProvider),
        onRefresh: _refresh,
        empty: EmptyState(
          icon: Destination.requests.icon,
          message: l10n.requestsEmpty,
          actionLabel: l10n.openMarket,
          onAction: () => context.go('/market'),
        ),
        itemBuilder: _row,
      ),
    );
  }

  Widget _row(BuildContext context, RequestEntry request) {
    final l10n = AppLocalizations.of(context);
    final amount = requestAmount(context, request);
    final day = context.format.day(parseDay(request.date));
    final (what, who) = switch (request) {
      SupplyEntry() => (
        l10n.youSupply(amount: amount),
        l10n.toOnDay(name: request.otherName, day: day),
      ),
      OfferEntry() => (
        l10n.youBuy(amount: amount),
        l10n.fromOnDay(name: request.otherName, day: day),
      ),
    };
    return ListRow(
      title: request.product,
      // A crop in trouble matters more than the status.
      status:
          cropRisk(l10n, request)?.chip ??
          requestStatusChip(l10n, request.status),
      fact: what,
      lines: [who],
      onTap: () => unawaited(context.push('/requests/${request.id}')),
    );
  }
}
