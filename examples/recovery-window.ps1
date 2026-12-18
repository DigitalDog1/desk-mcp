param([ValidateSet("A","B")][string]$Side, [string]$State)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName PresentationFramework,PresentationCore,WindowsBase
Add-Type -Name DemoWindow -Namespace Recovery -MemberDefinition @"
    [System.Runtime.InteropServices.DllImport("user32.dll")]
    public static extern bool ShowWindow(IntPtr h, int cmd);
"@
$form = New-Object Windows.Window
$form.Title = "Desk MCP   /   $Side"
$form.ShowActivated = $false
$form.WindowStartupLocation = 'Manual'
$form.Left = if ($Side -eq "A") { 36 } else { 452 }
$form.Top = 62
$form.Width = 402
$form.Height = 238
$form.ResizeMode = 'NoResize'
$form.Background = '#F0F5FF'
$stack = New-Object Windows.Controls.StackPanel
$stack.Margin = '24,16,24,16'
$form.Content = $stack
$label = New-Object Windows.Controls.TextBlock
$label.Text = "Окно $Side"
$label.FontSize = 25
$label.FontWeight = 'SemiBold'
$label.Foreground = '#142254'
$info = New-Object Windows.Controls.TextBlock
$info.Text = 'AutomationId = save'
$info.FontSize = 17
$info.Foreground = '#354378'
$info.Margin = '0,4,0,20'
$button = New-Object Windows.Controls.Button
$button.Name = 'save'
[Windows.Automation.AutomationProperties]::SetAutomationId($button,'save')
$button.Content = "Сохранить $Side"
$button.FontSize = 20
$button.FontWeight = 'SemiBold'
$button.BorderThickness = '0'
$button.Height = 66
$button.Background = '#193FCA'
$button.Foreground = 'White'
[void]$stack.Children.Add($label)
[void]$stack.Children.Add($info)
[void]$stack.Children.Add($button)
$timer = New-Object Windows.Threading.DispatcherTimer
$timer.Interval = [TimeSpan]::FromMilliseconds(80)
$timer.add_Tick({
    if ($Side -eq "A" -and [IO.File]::Exists("$State\pause")) {
        $timer.Stop()
        $label.Text = 'Окно A       Пауза 16 с'
        $button.Background = '#9F3407'
        $form.Dispatcher.Invoke([Windows.Threading.DispatcherPriority]::Render,[Action]{})
        [IO.File]::WriteAllText("$State\paused","A")
        [Threading.Thread]::Sleep(16000)
        $label.Text = 'Окно A'
        $button.Background = '#193FCA'
    }
})
$form.add_ContentRendered({
    $handle = (New-Object Windows.Interop.WindowInteropHelper($form)).Handle
    [void][Recovery.DemoWindow]::ShowWindow($handle,4)
    [IO.File]::WriteAllText("$State\$Side.hwnd",$handle.ToInt64().ToString())
    $timer.Start()
})
[void]$form.ShowDialog()
$timer.Stop()
