// Debug builds only. Sample text here is not translated.
import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/core/widgets/action_scaffold.dart';
import 'package:agrisync/core/widgets/app_button.dart';
import 'package:agrisync/core/widgets/async_list.dart';
import 'package:agrisync/core/widgets/audience_field.dart';
import 'package:agrisync/core/widgets/brand_header.dart';
import 'package:agrisync/core/widgets/charts.dart';
import 'package:agrisync/core/widgets/confirm_sheet.dart';
import 'package:agrisync/core/widgets/date_field.dart';
import 'package:agrisync/core/widgets/detail_header.dart';
import 'package:agrisync/core/widgets/detail_row.dart';
import 'package:agrisync/core/widgets/fact_panel.dart';
import 'package:agrisync/core/widgets/form_errors.dart';
import 'package:agrisync/core/widgets/initials_avatar.dart';
import 'package:agrisync/core/widgets/list_row.dart';
import 'package:agrisync/core/widgets/loading_rows.dart';
import 'package:agrisync/core/widgets/message_state.dart';
import 'package:agrisync/core/widgets/notification_bell.dart';
import 'package:agrisync/core/widgets/number_field.dart';
import 'package:agrisync/core/widgets/progress_line.dart';
import 'package:agrisync/core/widgets/publish_sheet.dart';
import 'package:agrisync/core/widgets/row_group.dart';
import 'package:agrisync/core/widgets/search_field.dart';
import 'package:agrisync/core/widgets/section.dart';
import 'package:agrisync/core/widgets/status_chip.dart';
import 'package:agrisync/core/widgets/working_text.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// Every shared widget, plus three sample screens that show them together.
final galleryRoute = GoRoute(
  path: '/gallery',
  builder: (context, state) => const _GalleryHome(),
  routes: [
    GoRoute(path: 'list', builder: (context, state) => const _SampleList()),
    GoRoute(path: 'detail', builder: (context, state) => const _SampleDetail()),
    GoRoute(path: 'form', builder: (context, state) => const _SampleForm()),
    GoRoute(path: 'buttons', builder: (context, state) => const _Buttons()),
    GoRoute(path: 'states', builder: (context, state) => const _States()),
    GoRoute(path: 'brand', builder: (context, state) => const _Brand()),
    GoRoute(path: 'charts', builder: (context, state) => const _Charts()),
  ],
);

class _GalleryHome extends StatelessWidget {
  const _GalleryHome();

  static const _pages = [
    ('Sample list', 'Requests waiting for an answer', 'list'),
    ('Sample detail', 'One request, with accept and reject', 'detail'),
    ('Sample form', 'Sending a supply request', 'form'),
    ('Buttons and statuses', 'Every kind, and the busy state', 'buttons'),
    ('Loading, empty and error', 'What a list shows without data', 'states'),
    ('Logo and tagline', 'The header of the sign-in screen', 'brand'),
    ('Charts', 'Bars, stacked bars and a doughnut, as on Home', 'charts'),
  ];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Widget gallery')),
      body: ListView(
        children: [
          RowGroup(
            children: [
              for (final (title, line, path) in _pages)
                ListRow(
                  title: title,
                  lines: [line],
                  onTap: () => context.go('/gallery/$path'),
                ),
            ],
          ),
        ],
      ),
    );
  }
}

class _SampleList extends StatelessWidget {
  const _SampleList();

  @override
  Widget build(BuildContext context) {
    const rows = [
      (
        'Tomatoes',
        '120 kg at Rs. 90.00 per kg',
        'Nimal Perera, Thu, 3 Dec',
        StatusChip(label: 'Awaiting review', tone: StatusTone.warning),
      ),
      (
        'Carrots',
        '80 kg at Rs. 210.00 per kg',
        'Kamala Silva, Fri, 4 Dec',
        StatusChip(label: 'Awaiting review', tone: StatusTone.warning),
      ),
      (
        'Green beans',
        '45.5 kg at Rs. 340.00 per kg',
        'Hill Country Growers, Fri, 4 Dec',
        StatusChip(label: 'Accepted', tone: StatusTone.success),
      ),
      (
        'Organic red onions from Dambulla, large',
        '300 kg at Rs. 185.00 per kg',
        'Dambulla Farmers Cooperative Society, Mon, 7 Dec',
        StatusChip(label: 'Accepted', tone: StatusTone.success),
      ),
      (
        'Leeks',
        '60 kg at Rs. 160.00 per kg',
        'Ruwan Fernando, Tue, 8 Dec',
        StatusChip(label: 'Rejected', tone: StatusTone.danger),
      ),
    ];
    return Scaffold(
      appBar: AppBar(title: const Text('Requests received')),
      body: AsyncList(
        value: const AsyncData(rows),
        onRefresh: () async => null,
        empty: const EmptyState(message: 'No requests to answer.'),
        itemBuilder: (context, row) {
          final (title, terms, who, status) = row;
          return ListRow(
            title: title,
            fact: terms,
            lines: [who],
            status: status,
            onTap: () => context.go('/gallery/detail'),
          );
        },
      ),
      bottomNavigationBar: DecoratedBox(
        position: DecorationPosition.foreground,
        decoration: BoxDecoration(
          border: Border(top: BorderSide(color: context.colors.border)),
        ),
        child: NavigationBar(
          selectedIndex: 0,
          destinations: const [
            NavigationDestination(
              icon: Icon(Icons.home_outlined),
              selectedIcon: Icon(Icons.home),
              label: 'Home',
            ),
            NavigationDestination(
              icon: Icon(Icons.storefront_outlined),
              label: 'Market',
            ),
            NavigationDestination(
              icon: Icon(Icons.grass_outlined),
              label: 'My produce',
            ),
            NavigationDestination(
              icon: Icon(Icons.inventory_2_outlined),
              label: 'Orders',
            ),
            NavigationDestination(icon: Icon(Icons.menu), label: 'More'),
          ],
        ),
      ),
    );
  }
}

class _SampleDetail extends StatelessWidget {
  const _SampleDetail();

  @override
  Widget build(BuildContext context) {
    return ActionScaffold(
      title: 'Request',
      actions: [
        AppButton.primary(
          label: 'Accept request',
          onPressed: () => showConfirmSheet(
            context,
            title: 'Accept this request?',
            facts: const [
              '120 kg of tomatoes from Nimal Perera at Rs. 90.00 per kg, '
                  'on Thu, 3 Dec.',
              "You'll still need 40 kg.",
            ],
            confirmLabel: 'Accept request',
          ),
        ),
        AppButton.danger(
          label: 'Reject',
          onPressed: () => showConfirmSheet(
            context,
            title: 'Reject this request?',
            facts: const ['Nimal Perera will see that you rejected it.'],
            confirmLabel: 'Reject request',
            danger: true,
          ),
        ),
        AppButton.secondary(
          label: 'Add to market',
          onPressed: () => showPublishSheet(
            context,
            facts: const ['Others can offer to supply it.'],
          ),
        ),
      ],
      children: const [
        DetailHeader(
          title: 'Tomatoes',
          figure: '120 kg',
          status: [
            StatusChip(label: 'Awaiting review', tone: StatusTone.warning),
          ],
        ),
        SizedBox(height: Space.lg),
        FactPanel(
          children: [
            DetailRow(label: 'From', value: 'Nimal Perera'),
            DetailRow(label: 'Price', value: 'Rs. 90.00 per kg'),
            DetailRow(label: 'Total', value: 'Rs. 10,800.00'),
            DetailRow(label: 'Delivery', value: 'Thu, 3 Dec'),
          ],
        ),
        Section(
          title: 'Your demand',
          children: [ProgressLine(label: '40 of 200 kg arranged', value: 0.2)],
        ),
      ],
    );
  }
}

class _SampleForm extends StatefulWidget {
  const _SampleForm();

  @override
  State<_SampleForm> createState() => _SampleFormState();
}

class _SampleFormState extends State<_SampleForm> {
  var _audience = marketRoles.toSet();
  final _quantity = TextEditingController(text: '80');
  final _price = TextEditingController();
  final _temperature = TextEditingController();
  DateTime? _day = DateTime(2026, 12, 10);
  List<String> _errors = const [];

  @override
  void dispose() {
    _quantity.dispose();
    _price.dispose();
    _temperature.dispose();
    super.dispose();
  }

  void _send() {
    if (_price.text.isEmpty) {
      setState(() => _errors = const ['Enter your price per kg.']);
      return;
    }
    setState(() => _errors = const []);
    ScaffoldMessenger.of(context)
        .showSnackBar(const SnackBar(content: Text('Request sent')));
  }

  @override
  Widget build(BuildContext context) {
    return ActionScaffold(
      title: 'Supply tomatoes',
      actions: [AppButton.primary(label: 'Send request', onPressed: _send)],
      children: [
        Text(
          'Green Valley Hotel still needs 80 kg by Thu, 10 Dec.',
          style: AppText.body.copyWith(color: context.colors.textMuted),
        ),
        const SizedBox(height: Space.xl),
        if (_errors.isNotEmpty) ...[
          FormErrors(messages: _errors),
          const SizedBox(height: Space.lg),
        ],
        NumberField.quantity(
          label: 'How much can you supply?',
          controller: _quantity,
          unit: 'kg',
        ),
        const SizedBox(height: Space.lg),
        NumberField.money(
          label: 'Your price',
          controller: _price,
          unit: 'Rs. per kg',
          textInputAction: TextInputAction.done,
        ),
        const SizedBox(height: Space.lg),
        NumberField.reading(
          label: 'Temperature',
          controller: _temperature,
          unit: '°C',
          signed: true,
        ),
        const SizedBox(height: Space.lg),
        DateField(
          label: 'Delivery day',
          value: _day,
          firstDate: DateTime(2026, 12),
          lastDate: DateTime(2027, 12),
          onChanged: (day) => setState(() => _day = day),
          onCleared: () => setState(() => _day = null),
        ),
        const SizedBox(height: Space.lg),
        AudienceField(
          value: _audience,
          onChanged: (audience) => setState(() => _audience = audience),
        ),
      ],
    );
  }
}

class _Buttons extends StatelessWidget {
  const _Buttons();

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Buttons and statuses')),
      body: ListView(
        padding: const EdgeInsets.all(Space.screen),
        children: [
          const _SampleSearch(),
          const SizedBox(height: Space.lg),
          AppButton.primary(label: 'Main action', onPressed: () {}),
          const SizedBox(height: Space.md),
          AppButton.primary(label: 'Sending', onPressed: () {}, busy: true),
          const SizedBox(height: Space.md),
          const AppButton.primary(label: 'Not available', onPressed: null),
          const SizedBox(height: Space.md),
          AppButton.secondary(label: 'Other action', onPressed: () {}),
          const SizedBox(height: Space.md),
          AppButton.danger(label: 'Cancel order', onPressed: () {}),
          const SizedBox(height: Space.xl),
          const Wrap(
            spacing: Space.sm,
            runSpacing: Space.sm,
            children: [
              StatusChip(label: 'Delivered', tone: StatusTone.success),
              StatusChip(label: 'Use soon', tone: StatusTone.warning),
              StatusChip(label: 'Failed', tone: StatusTone.danger),
              StatusChip(label: 'In progress', tone: StatusTone.info),
              StatusChip(label: 'Withdrawn', tone: StatusTone.neutral),
            ],
          ),
        ],
      ),
    );
  }
}

class _SampleSearch extends StatefulWidget {
  const _SampleSearch();

  @override
  State<_SampleSearch> createState() => _SampleSearchState();
}

class _SampleSearchState extends State<_SampleSearch> {
  final _search = TextEditingController();

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => SearchField(
    controller: _search,
    hint: 'Search by product',
    leading: const Icon(Icons.search),
  );
}

class _Brand extends StatelessWidget {
  const _Brand();

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Logo and tagline')),
      body: ListView(
        padding: const EdgeInsets.all(Space.screen),
        children: const [
          BrandHeader(),
          SizedBox(height: Space.xl),
          Row(
            spacing: Space.lg,
            children: [
              InitialsAvatar(firstName: 'Jane', lastName: 'Perera'),
              InitialsAvatar(
                firstName: 'Jane',
                lastName: 'Perera',
                size: Sizes.avatarLarge,
              ),
              NotificationBell(unread: 3, onPressed: _nothing),
              NotificationBell(unread: 120, onPressed: _nothing),
            ],
          ),
        ],
      ),
    );
  }
}

class _States extends StatelessWidget {
  const _States();

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Loading, empty and error')),
      body: ListView(
        children: [
          const LoadingRows(count: 3),
          const Padding(
            padding: EdgeInsets.all(Space.screen),
            child: WorkingText('Thinking'),
          ),
          const SizedBox(height: Space.lg),
          EmptyState(
            icon: Icons.receipt_long_outlined,
            message:
                'No orders yet. Orders appear here when a buyer accepts your '
                'request.',
            actionLabel: 'See what buyers need',
            onAction: () {},
          ),
          const Divider(),
          ErrorState(
            message:
                "Can't reach the server. Check your connection and try again.",
            onRetry: () {},
          ),
        ],
      ),
    );
  }
}

void _nothing() {}

class _Charts extends StatelessWidget {
  const _Charts();

  @override
  Widget build(BuildContext context) {
    final colors = context.colors.chart;
    const products = ['Tomatoes', 'Carrots', 'Leeks', 'Pumpkin', 'Cabbage'];
    final series = [
      ChartSeries(
        label: 'Needed',
        color: colors.orange,
        values: const [200, 120, 40, 80, 300],
      ),
      ChartSeries(
        label: 'For sale now',
        color: colors.green,
        values: const [50, 60, 75, 20, 20],
      ),
      ChartSeries(
        label: 'Coming',
        color: colors.lightBlue,
        values: const [30, 90, 0, 40, 0],
      ),
    ];
    final slices = [
      ChartSeries(label: 'Short', color: colors.red, values: const [2]),
      ChartSeries(
        label: 'Covered later',
        color: colors.yellow,
        values: const [1],
      ),
      ChartSeries(label: 'Covered', color: colors.green, values: const [1]),
      ChartSeries(
        label: 'Supply only',
        color: colors.lightBlue,
        values: const [1],
      ),
    ];
    final details = [
      for (final (i, product) in products.indexed)
        ChartDetail(
          title: product,
          values: [for (final s in series) (s.label, '${s.values[i]} kg')],
        ),
    ];
    return Scaffold(
      appBar: AppBar(title: const Text('Charts')),
      body: ListView(
        padding: const EdgeInsets.symmetric(vertical: Space.sm),
        children: [
          ChartCard(
            title: 'Demand vs supply',
            takeaway: 'Bars side by side. Numbers opens the values.',
            chart: BarsChart(labels: products, series: series),
            legend: series,
            details: details,
          ),
          ChartCard(
            title: 'Stacked',
            chart: BarsChart(labels: products, series: series, stacked: true),
            legend: series,
            details: details,
          ),
          ChartCard(
            title: 'Market balance',
            chart: DoughnutChart(slices: slices),
            legend: slices,
            details: details,
          ),
          const ChartCard(
            title: 'Empty',
            chart: SizedBox(),
            details: [],
            empty: 'Nothing to show yet.',
          ),
        ],
      ),
    );
  }
}
