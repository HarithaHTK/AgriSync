import 'dart:async';

import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/widgets/async_list.dart';
import 'package:agrisync/core/widgets/list_row.dart';
import 'package:agrisync/core/widgets/message_state.dart';
import 'package:agrisync/core/widgets/request_status_chip.dart';
import 'package:agrisync/features/market/application/market_controller.dart';
import 'package:agrisync/features/market/presentation/widgets/need_text.dart';
import 'package:agrisync/features/requests/application/requests_controller.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// What others need supplied.
class MarketScreen extends ConsumerStatefulWidget {
  const MarketScreen({this.product, super.key});

  /// What to search for from the start.
  final String? product;

  @override
  ConsumerState<MarketScreen> createState() => _MarketScreenState();
}

class _MarketScreenState extends ConsumerState<MarketScreen> {
  late final _search = TextEditingController(text: widget.product);

  @override
  void initState() {
    super.initState();
    _search.addListener(() => setState(() {}));
  }

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  Future<Object?> _refresh() {
    ref.invalidate(mySupplyRequestsProvider);
    return ref.refresh(needsProvider.future);
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final pending = ref.watch(pendingRequestsProvider);
    final typed = _search.text.trim();
    final query = typed.toLowerCase();
    return Scaffold(
      appBar: AppBar(title: Text(l10n.navMarket)),
      body: AsyncList<FeedPost>(
        value: ref.watch(needsProvider),
        onRefresh: _refresh,
        empty: EmptyState(message: l10n.marketEmpty),
        header: _searchField(context),
        where: (post) => post.product.toLowerCase().contains(query),
        noMatch: l10n.marketNoMatch(query: typed),
        itemBuilder: (context, post) => _row(context, post, pending[post.id]),
      ),
    );
  }

  Widget _searchField(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return DecoratedBox(
      decoration: BoxDecoration(
        border: Border(bottom: BorderSide(color: context.colors.border)),
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(
          horizontal: Space.screen,
          vertical: Space.sm,
        ),
        child: TextField(
          controller: _search,
          textInputAction: TextInputAction.search,
          decoration: InputDecoration(
            hintText: l10n.searchByProduct,
            prefixIcon: const Icon(Icons.search),
            suffixIcon: _search.text.isEmpty
                ? null
                : IconButton(
                    tooltip: l10n.clearSearch,
                    onPressed: _search.clear,
                    icon: const Icon(Icons.close),
                  ),
          ),
        ),
      ),
    );
  }

  Widget _row(
    BuildContext context,
    FeedPost post,
    List<SupplyRequest>? pending,
  ) {
    final l10n = AppLocalizations.of(context);
    return ListRow(
      title: post.product,
      status: pending == null ? null : requestStatusChip(l10n, 'PENDING'),
      lines: [
        l10n.stillNeeded(
          quantity: context.format.quantity(post.remaining, post.unit),
        ),
        l10n.posterNeedsBy(
          name: posterName(post),
          when: neededWhen(context, post),
        ),
      ],
      onTap: () => unawaited(context.push('/market/${post.id}')),
    );
  }
}
