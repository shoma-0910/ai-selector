import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { EventCalendar, CalendarEvent } from "@/components/EventCalendar";
import { ScheduleTable, ScheduleItem } from "@/components/ScheduleTable";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Plus, ChevronDown, ChevronUp, Calendar, List, MapPin, Phone, Clock, User, FileText, AlertCircle, CheckCircle, DollarSign } from "lucide-react";
import { format, eachDayOfInterval, parseISO } from "date-fns";
import { ja } from "date-fns/locale";
import { EventDetailModal } from "@/components/EventDetailModal";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";

interface Event {
  id: string;
  storeId: string;
  storeName?: string;
  storeAddress?: string;
  manager: string;
  startDate: string;
  endDate: string;
  status: "予定" | "実施中" | "終了" | "キャンセル";
  estimatedCost: number;
  actualProfit?: number;
  actualRevenue?: number;
  itemsPurchased?: number;
  notes?: string;
  googleCalendarEventId?: string;
}

interface Store {
  id: string;
  name: string;
  address: string;
}

interface RegisteredStore {
  id: string;
  name: string;
  address: string;
  phoneNumber?: string;
  openingHours?: string[];
  registeredAt: string;
}

interface SaleForm {
  saleDate: string;
  revenue: string;
  itemsSold: string;
  notes: string;
}

interface DaySale {
  date: string;
  revenue: string;
  itemsSold: string;
}

interface ReservationRequest {
  id: string;
  organizationId: string;
  storeId: string;
  storeName: string;
  storeAddress: string;
  storePhone?: string;
  startDate: string;
  endDate: string;
  manager: string;
  status: "pending" | "approved" | "pending_confirmation" | "confirmed" | "rejected" | "completed";
  estimatedCost?: number;
  notes?: string;
  createdAt: string;
}

export default function CalendarSchedule() {
  const { toast } = useToast();
  const [eventDetailModalOpen, setEventDetailModalOpen] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<Event | null>(null);
  const [selectedStore, setSelectedStore] = useState<RegisteredStore | null>(null);
  const [saleDialogOpen, setSaleDialogOpen] = useState(false);
  const [selectedStoreForSale, setSelectedStoreForSale] = useState<RegisteredStore | null>(null);
  const [saleForm, setSaleForm] = useState<SaleForm>({
    saleDate: new Date().toISOString().split('T')[0],
    revenue: '',
    itemsSold: '',
    notes: '',
  });
  const [daySales, setDaySales] = useState<DaySale[]>([]);
  const [saleInputMode, setSaleInputMode] = useState<'single' | 'multi'>('single');
  const [reservationDetailOpen, setReservationDetailOpen] = useState(false);
  const [selectedReservationRequest, setSelectedReservationRequest] = useState<ReservationRequest | null>(null);

  const { data: events = [], isLoading: eventsLoading } = useQuery<Event[]>({
    queryKey: ["/api/events"],
  });

  const { data: stores = [], isLoading: storesLoading } = useQuery<Store[]>({
    queryKey: ["/api/stores"],
  });

  const { data: registeredStores = [], isLoading: registeredStoresLoading } = useQuery<RegisteredStore[]>({
    queryKey: ["/api/registered-stores"],
  });

  const { data: reservationRequests = [], isLoading: reservationRequestsLoading } = useQuery<ReservationRequest[]>({
    queryKey: ["/api/reservation-requests"],
  });

  const updateProfitMutation = useMutation({
    mutationFn: async ({ id, profit }: { id: string; profit: number }) => {
      const res = await apiRequest("PATCH", `/api/events/${id}`, {
        actualProfit: profit,
      });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/events"] });
      toast({
        title: "成功",
        description: "実績粗利を更新しました",
      });
    },
    onError: () => {
      toast({
        title: "エラー",
        description: "更新に失敗しました",
        variant: "destructive",
      });
    },
  });

  const addToCalendarMutation = useMutation({
    mutationFn: async (eventId: string) => {
      const res = await apiRequest("POST", `/api/events/${eventId}/add-to-calendar`);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/events"] });
      toast({
        title: "成功",
        description: "Googleカレンダーに追加しました",
      });
    },
    onError: () => {
      toast({
        title: "エラー",
        description: "Googleカレンダーへの追加に失敗しました",
        variant: "destructive",
      });
    },
  });

  const updateEventMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: any }) => {
      const res = await apiRequest("PATCH", `/api/events/${id}`, data);
      return await res.json();
    },
    onSuccess: (updatedEvent) => {
      queryClient.invalidateQueries({ queryKey: ["/api/events"] });
      // Update selectedEvent to reflect the changes in the modal
      setSelectedEvent(updatedEvent);
      toast({
        title: "成功",
        description: "催事情報を更新しました",
      });
    },
    onError: () => {
      toast({
        title: "エラー",
        description: "更新に失敗しました",
        variant: "destructive",
      });
    },
  });

  const handleUpdateProfit = (id: string, profit: number) => {
    updateProfitMutation.mutate({ id, profit });
  };

  const handleEdit = (schedule: ScheduleItem) => {
    handleStoreClick(schedule.id);
  };

  const handleStoreClick = (eventId: string) => {
    // Check if this is a reservation request (要請中)
    if (eventId.startsWith('request-')) {
      const requestId = eventId.replace('request-', '');
      const reservationRequest = reservationRequests.find(r => r.id === requestId);
      if (reservationRequest) {
        setSelectedReservationRequest(reservationRequest);
        setReservationDetailOpen(true);
      }
      return;
    }

    const eventData = events.find((e) => e.id === eventId);
    if (!eventData) return;

    const registeredStore = registeredStores.find((s) => s.id === eventData.storeId);
    const regularStore = stores.find((s) => s.id === eventData.storeId);
    
    if (registeredStore) {
      setSelectedEvent(eventData);
      setSelectedStore(registeredStore);
      setEventDetailModalOpen(true);
    } else if (regularStore) {
      setSelectedEvent(eventData);
      setSelectedStore({
        id: regularStore.id,
        name: regularStore.name,
        address: regularStore.address,
        registeredAt: new Date().toISOString(),
      });
      setEventDetailModalOpen(true);
    } else if (eventData.storeName && eventData.storeAddress) {
      // Use store info from event (for events created from reservation requests with placeId)
      setSelectedEvent(eventData);
      setSelectedStore({
        id: eventData.storeId,
        name: eventData.storeName,
        address: eventData.storeAddress,
        registeredAt: new Date().toISOString(),
      });
      setEventDetailModalOpen(true);
    }
  };

  const handleEventClick = (event: CalendarEvent) => {
    if (event.isReservationRequest) {
      const requestId = event.id.replace('request-', '');
      const reservationRequest = reservationRequests.find(r => r.id === requestId);
      if (reservationRequest) {
        setSelectedReservationRequest(reservationRequest);
        setReservationDetailOpen(true);
      }
    } else {
      handleStoreClick(event.id);
    }
  };

  const handleAddToGoogleCalendar = () => {
    if (selectedEvent) {
      addToCalendarMutation.mutate(selectedEvent.id);
    }
  };

  const handleSaveEvent = (eventId: string, data: any) => {
    updateEventMutation.mutate({ id: eventId, data });
  };

  const handleSelectSlot = (slotInfo: { start: Date; end: Date }) => {
    console.log("Slot selected:", slotInfo);
  };

  const updateEventSaleMutation = useMutation({
    mutationFn: async (data: { eventId: string; revenue: number; items: number }) => {
      const res = await apiRequest("PATCH", `/api/events/${data.eventId}`, {
        actualRevenue: data.revenue,
        itemsPurchased: data.items,
        actualProfit: data.revenue,
      });
      return await res.json();
    },
    onSuccess: (updatedEvent) => {
      // Invalidate and refetch events
      queryClient.invalidateQueries({ queryKey: ['/api/events'] });
      
      // Update selected event with new data
      if (selectedEvent && updatedEvent) {
        setSelectedEvent({
          ...selectedEvent,
          actualRevenue: updatedEvent.actualRevenue,
          itemsPurchased: updatedEvent.itemsPurchased,
          actualProfit: updatedEvent.actualProfit,
        });
      }
      
      toast({
        title: "粗利を登録しました",
        description: "粗利データが保存されました。",
      });
      setSaleDialogOpen(false);
      setSaleForm({
        saleDate: new Date().toISOString().split('T')[0],
        revenue: '',
        itemsSold: '',
        notes: '',
      });
      queryClient.invalidateQueries({ queryKey: ['/api/events'] });
      queryClient.invalidateQueries({ queryKey: ['/api/sales-analytics'] });
    },
    onError: (error: any) => {
      toast({
        title: "登録に失敗しました",
        description: error.message || "もう一度お試しください。",
        variant: "destructive",
      });
    },
  });

  const handleOpenSaleDialog = (store: RegisteredStore) => {
    setSelectedStoreForSale(store);
    setSaleDialogOpen(true);
    
    // Load existing sale data if available
    if (selectedEvent) {
      setSaleForm({
        saleDate: new Date().toISOString().split('T')[0],
        revenue: selectedEvent.actualRevenue?.toString() || '',
        itemsSold: selectedEvent.itemsPurchased?.toString() || '',
        notes: '',
      });

      const days = eachDayOfInterval({
        start: parseISO(selectedEvent.startDate),
        end: parseISO(selectedEvent.endDate),
      });
      setDaySales(days.map(day => ({
        date: format(day, 'yyyy-MM-dd'),
        revenue: '',
        itemsSold: '',
      })));
    } else {
      setSaleForm({
        saleDate: new Date().toISOString().split('T')[0],
        revenue: '',
        itemsSold: '',
        notes: '',
      });
    }
    setSaleInputMode('single');
  };

  const requestConfirmationMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await apiRequest("POST", `/api/reservation-requests/${id}/request-confirmation`, {});
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/reservation-requests"] });
      setReservationDetailOpen(false);
      setSelectedReservationRequest(null);
      toast({
        title: "確定申込完了",
        description: "予約代行に確定申込を送信しました。最終確認をお待ちください。",
      });
    },
    onError: (error: any) => {
      toast({
        title: "エラー",
        description: error.message || "確定申込に失敗しました",
        variant: "destructive",
      });
    },
  });

  const handleSaveSale = () => {
    if (!selectedEvent) {
      toast({
        title: "エラー",
        description: "イベントが選択されていません。",
        variant: "destructive",
      });
      return;
    }
    
    if (saleInputMode === 'single') {
      if (!saleForm.revenue || !saleForm.itemsSold) {
        toast({
          title: "入力が不足しています",
          description: "粗利と買取品目数を入力してください。",
          variant: "destructive",
        });
        return;
      }
      updateEventSaleMutation.mutate({
        eventId: selectedEvent.id,
        revenue: parseInt(saleForm.revenue),
        items: parseInt(saleForm.itemsSold),
      });
    } else {
      // Multi-day mode: sum up all day sales
      const totalRevenue = daySales.reduce((sum, day) => sum + (parseInt(day.revenue) || 0), 0);
      const totalItems = daySales.reduce((sum, day) => sum + (parseInt(day.itemsSold) || 0), 0);
      
      if (totalRevenue === 0 && totalItems === 0) {
        toast({
          title: "入力が不足しています",
          description: "少なくとも1日の粗利を入力してください。",
          variant: "destructive",
        });
        return;
      }
      
      // Save aggregated sales
      updateEventSaleMutation.mutate({
        eventId: selectedEvent.id,
        revenue: totalRevenue,
        items: totalItems,
      });
    }
  };

  const getStoreName = (storeId: string) => {
    const store = stores.find((s) => s.id === storeId);
    if (store) return store.name;
    
    const registeredStore = registeredStores.find((s) => s.id === storeId);
    if (registeredStore) return registeredStore.name;
    
    return "不明な店舗";
  };

  // Create calendar events from regular events
  const eventCalendarItems: CalendarEvent[] = events.map((event) => ({
    id: event.id,
    title: event.storeName || getStoreName(event.storeId),
    start: new Date(event.startDate),
    end: new Date(event.endDate),
    status: event.status,
    isReservationRequest: false,
  }));

  // Create calendar events from reservation requests (pending, approved, pending_confirmation)
  const pendingRequestCalendarItems: CalendarEvent[] = reservationRequests
    .filter((req) => req.status === "pending" || req.status === "approved" || req.status === "pending_confirmation")
    .map((req) => {
      let title = "";
      let status: "要請中" | "要請確認" | "確定申込中" = "要請中";
      
      if (req.status === "pending") {
        title = `[要請中] ${req.storeName}`;
        status = "要請中";
      } else if (req.status === "approved") {
        title = `[要請確認] ${req.storeName}`;
        status = "要請確認";
      } else if (req.status === "pending_confirmation") {
        title = `[確定申込中] ${req.storeName}`;
        status = "確定申込中";
      }
      
      return {
        id: `request-${req.id}`,
        title,
        start: new Date(req.startDate),
        end: new Date(req.endDate),
        status,
        isReservationRequest: true,
      };
    });

  // Combine both into one list
  const calendarEvents: CalendarEvent[] = [...eventCalendarItems, ...pendingRequestCalendarItems];

  const schedules: ScheduleItem[] = [
    ...events.map((event) => ({
      id: event.id,
      storeId: event.storeId,
      storeName: event.storeName || getStoreName(event.storeId),
      manager: event.manager,
      startDate: format(new Date(event.startDate), "yyyy-MM-dd"),
      endDate: format(new Date(event.endDate), "yyyy-MM-dd"),
      status: event.status,
      estimatedCost: event.estimatedCost,
      actualProfit: event.actualProfit,
      notes: event.notes,
    })),
    ...reservationRequests
      .filter((req) => req.status === "pending" || req.status === "approved" || req.status === "pending_confirmation")
      .map((req) => {
        let status: "要請中" | "要請確認" | "確定申込中" = "要請中";
        if (req.status === "pending") {
          status = "要請中";
        } else if (req.status === "approved") {
          status = "要請確認";
        } else if (req.status === "pending_confirmation") {
          status = "確定申込中";
        }
        
        return {
          id: `request-${req.id}`,
          storeId: req.storeId,
          storeName: req.storeName,
          manager: req.manager,
          startDate: format(new Date(req.startDate), "yyyy-MM-dd"),
          endDate: format(new Date(req.endDate), "yyyy-MM-dd"),
          status,
          estimatedCost: req.estimatedCost ?? 0,
          actualProfit: undefined,
          notes: undefined,
        };
      }),
  ];

  if (eventsLoading || storesLoading || registeredStoresLoading || reservationRequestsLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="fade-in space-y-6 sm:space-y-8 px-2 sm:px-0">
      <div>
        <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold gradient-text mb-1 sm:mb-2">カレンダー・スケジュール</h1>
        <p className="text-sm sm:text-base lg:text-lg text-muted-foreground">
          催事スケジュールの確認と実績粗利の入力ができます
        </p>
      </div>

      <Tabs defaultValue="calendar" className="w-full">
        <TabsList className="grid w-full max-w-md grid-cols-2">
          <TabsTrigger value="calendar" className="flex items-center gap-2" data-testid="tab-calendar">
            <Calendar className="h-4 w-4" />
            カレンダー
          </TabsTrigger>
          <TabsTrigger value="list" className="flex items-center gap-2" data-testid="tab-list">
            <List className="h-4 w-4" />
            催事一覧
          </TabsTrigger>
        </TabsList>
        <TabsContent value="calendar" className="mt-4">
          <EventCalendar
            events={calendarEvents}
            onEventClick={handleEventClick}
            onSelectSlot={handleSelectSlot}
          />
        </TabsContent>
        <TabsContent value="list" className="mt-4">
          <ScheduleTable
            schedules={schedules}
            onUpdateProfit={handleUpdateProfit}
            onEdit={handleEdit}
            onStoreClick={handleStoreClick}
          />
        </TabsContent>
      </Tabs>

      <EventDetailModal
        open={eventDetailModalOpen}
        onOpenChange={setEventDetailModalOpen}
        event={selectedEvent}
        store={selectedStore}
        onAddToGoogleCalendar={handleAddToGoogleCalendar}
        isAddingToCalendar={addToCalendarMutation.isPending}
        onSave={handleSaveEvent}
        isSaving={updateEventMutation.isPending}
        onOpenSaleDialog={() => {
          if (selectedStore) {
            handleOpenSaleDialog(selectedStore);
          }
        }}
      />

      <Dialog open={saleDialogOpen} onOpenChange={setSaleDialogOpen}>
        <DialogContent className="w-[95vw] sm:w-full max-h-[90vh] overflow-y-auto" data-testid="dialog-add-sale-calendar">
          <DialogHeader>
            <DialogTitle className="text-lg sm:text-xl">粗利を登録</DialogTitle>
            <DialogDescription className="text-sm sm:text-base">
              {selectedStoreForSale?.name} の粗利情報を記録します
            </DialogDescription>
          </DialogHeader>
          
          {/* Current totals summary */}
          {saleInputMode === 'multi' ? (
            <div className="mb-4 p-2 bg-muted rounded-md text-sm">
              <div className="flex justify-between">
                <span>合計粗利金額:</span>
                <span className="font-semibold">¥{daySales.reduce((sum, day) => sum + (parseInt(day.revenue) || 0), 0).toLocaleString('ja-JP')}</span>
              </div>
              <div className="flex justify-between">
                <span>合計買取品目数:</span>
                <span className="font-semibold">{daySales.reduce((sum, day) => sum + (parseInt(day.itemsSold) || 0), 0)}個</span>
              </div>
            </div>
          ) : null}

          {/* Input mode selector */}
          <div className="flex gap-2 mb-4">
            <Button
              size="sm"
              variant={saleInputMode === 'single' ? 'default' : 'outline'}
              onClick={() => setSaleInputMode('single')}
              className="text-xs sm:text-sm"
            >
              一括登録
            </Button>
            <Button
              size="sm"
              variant={saleInputMode === 'multi' ? 'default' : 'outline'}
              onClick={() => {
                // Initialize day sales when switching to multi mode
                if (selectedEvent) {
                  const days = eachDayOfInterval({
                    start: parseISO(selectedEvent.startDate),
                    end: parseISO(selectedEvent.endDate),
                  });
                  setDaySales(days.map(day => ({
                    date: format(day, 'yyyy-MM-dd'),
                    revenue: '',
                    itemsSold: '',
                  })));
                }
                setSaleInputMode('multi');
              }}
              className="text-xs sm:text-sm"
            >
              日単位入力
            </Button>
          </div>
          
          {saleInputMode === 'single' ? (
            <div className="space-y-3 sm:space-y-4">
              <div className="space-y-1 sm:space-y-2">
                <Label htmlFor="sale-revenue-cal" className="text-sm sm:text-base">粗利金額（円）</Label>
                <Input
                  id="sale-revenue-cal"
                  type="number"
                  placeholder="0"
                  value={saleForm.revenue}
                  onChange={(e) => setSaleForm({ ...saleForm, revenue: e.target.value })}
                  data-testid="input-sale-revenue-calendar"
                  className="text-sm sm:text-base"
                />
              </div>

              <div className="space-y-1 sm:space-y-2">
                <Label htmlFor="sale-items-cal" className="text-sm sm:text-base">買取品目数</Label>
                <Input
                  id="sale-items-cal"
                  type="number"
                  placeholder="0"
                  value={saleForm.itemsSold}
                  onChange={(e) => setSaleForm({ ...saleForm, itemsSold: e.target.value })}
                  data-testid="input-sale-items-calendar"
                  className="text-sm sm:text-base"
                />
              </div>

              <div className="space-y-1 sm:space-y-2">
                <Label htmlFor="sale-notes-cal" className="text-sm sm:text-base">備考（オプション）</Label>
                <Input
                  id="sale-notes-cal"
                  placeholder="特記事項など"
                  value={saleForm.notes}
                  onChange={(e) => setSaleForm({ ...saleForm, notes: e.target.value })}
                  data-testid="input-sale-notes-calendar"
                  className="text-sm sm:text-base"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <Label className="text-sm font-medium">各日付ごとの粗利を入力</Label>
              {daySales && daySales.length > 0 ? (
                <div className="max-h-[400px] overflow-y-auto border rounded-md p-2">
                  {daySales.map((day, idx) => (
                    <div key={day.date} className="flex items-center gap-2 py-2 px-2 border-b last:border-0 hover:bg-muted/50">
                      <div className="min-w-[70px]">
                        <p className="text-xs font-medium">{format(parseISO(day.date), 'M月d日', { locale: ja })}</p>
                      </div>
                      <Input
                        type="number"
                        placeholder="粗利"
                        value={day.revenue}
                        onChange={(e) => {
                          const newDaySales = [...daySales];
                          newDaySales[idx].revenue = e.target.value;
                          setDaySales(newDaySales);
                        }}
                        className="text-xs h-8 flex-1"
                      />
                      <Input
                        type="number"
                        placeholder="品目"
                        value={day.itemsSold}
                        onChange={(e) => {
                          const newDaySales = [...daySales];
                          newDaySales[idx].itemsSold = e.target.value;
                          setDaySales(newDaySales);
                        }}
                        className="text-xs h-8 flex-1"
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">イベント期間のデータを読み込み中...</p>
              )}
            </div>
          )}

          <DialogFooter className="flex-col-reverse sm:flex-row gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => setSaleDialogOpen(false)}
              data-testid="button-cancel-sale-calendar"
              className="text-sm sm:text-base"
            >
              キャンセル
            </Button>
            <Button
              onClick={handleSaveSale}
              disabled={updateEventSaleMutation.isPending}
              data-testid="button-save-sale-calendar"
              className="text-sm sm:text-base"
            >
              {updateEventSaleMutation.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  保存中...
                </>
              ) : (
                "保存"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={reservationDetailOpen} onOpenChange={setReservationDetailOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto" data-testid="dialog-reservation-detail">
          <DialogHeader>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pr-8">
              <DialogTitle className="text-xl sm:text-2xl" data-testid="text-reservation-detail-title">
                予約リクエスト詳細
              </DialogTitle>
              {selectedReservationRequest && (
                <>
                  {selectedReservationRequest.status === "pending" && (
                    <Badge 
                      variant="outline" 
                      className="bg-yellow-500/10 text-yellow-700 dark:text-yellow-400 border-yellow-500 text-sm px-3 py-1"
                      data-testid="badge-request-status"
                    >
                      要請中
                    </Badge>
                  )}
                  {selectedReservationRequest.status === "approved" && (
                    <Badge 
                      variant="outline" 
                      className="bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500 text-sm px-3 py-1"
                      data-testid="badge-request-status"
                    >
                      要請確認
                    </Badge>
                  )}
                  {selectedReservationRequest.status === "pending_confirmation" && (
                    <Badge 
                      variant="outline" 
                      className="bg-cyan-500/10 text-cyan-700 dark:text-cyan-400 border-cyan-500 text-sm px-3 py-1"
                      data-testid="badge-request-status"
                    >
                      確定申込中
                    </Badge>
                  )}
                </>
              )}
            </div>
          </DialogHeader>

          {selectedReservationRequest && (
            <div className="space-y-6 pt-4">
              {/* 店舗情報 */}
              <div>
                <h3 className="text-lg font-semibold mb-4">店舗情報</h3>
                <div className="space-y-3">
                  <div>
                    <p className="text-sm font-medium mb-1">店舗名</p>
                    <div className="flex items-center gap-2">
                      <Badge 
                        variant="outline" 
                        className="bg-orange-500/10 border-orange-500"
                      >
                        スーパー
                      </Badge>
                      <p className="font-medium" data-testid="text-store-name">
                        {selectedReservationRequest.storeName}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <MapPin className="w-4 h-4 text-muted-foreground mt-0.5 flex-shrink-0" />
                    <div>
                      <p className="text-sm font-medium mb-1">住所</p>
                      <p className="text-sm text-muted-foreground" data-testid="text-store-address">
                        {selectedReservationRequest.storeAddress}
                      </p>
                    </div>
                  </div>

                  {selectedReservationRequest.storePhone && (
                    <div className="flex items-start gap-3">
                      <Phone className="w-4 h-4 text-muted-foreground mt-0.5 flex-shrink-0" />
                      <div>
                        <p className="text-sm font-medium mb-1">電話番号</p>
                        <a 
                          href={`tel:${selectedReservationRequest.storePhone}`}
                          className="text-sm text-primary hover:underline"
                          data-testid="link-store-phone"
                        >
                          {selectedReservationRequest.storePhone}
                        </a>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <Separator />

              {/* 予約リクエスト情報 */}
              <div>
                <h3 className="text-lg font-semibold mb-4">リクエスト情報</h3>
                <div className="space-y-3">
                  <div className="flex items-start gap-3">
                    <User className="w-4 h-4 text-muted-foreground mt-0.5 flex-shrink-0" />
                    <div>
                      <p className="text-sm font-medium mb-1">担当者</p>
                      <p className="text-sm" data-testid="text-request-manager">
                        {selectedReservationRequest.manager}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <Calendar className="w-4 h-4 text-muted-foreground mt-0.5 flex-shrink-0" />
                    <div>
                      <p className="text-sm font-medium mb-1">希望期間</p>
                      <p className="text-sm font-mono" data-testid="text-request-period">
                        {format(new Date(selectedReservationRequest.startDate), "PPP", { locale: ja })} - {format(new Date(selectedReservationRequest.endDate), "PPP", { locale: ja })}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <Clock className="w-4 h-4 text-muted-foreground mt-0.5 flex-shrink-0" />
                    <div>
                      <p className="text-sm font-medium mb-1">リクエスト日時</p>
                      <p className="text-sm" data-testid="text-request-created">
                        {format(new Date(selectedReservationRequest.createdAt), "PPP HH:mm", { locale: ja })}
                      </p>
                    </div>
                  </div>

                  {selectedReservationRequest.notes && (
                    <div className="flex items-start gap-3">
                      <FileText className="w-4 h-4 text-muted-foreground mt-0.5 flex-shrink-0" />
                      <div>
                        <p className="text-sm font-medium mb-1">備考</p>
                        <p className="text-sm text-muted-foreground whitespace-pre-wrap" data-testid="text-request-notes">
                          {selectedReservationRequest.notes}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <Separator />

              {selectedReservationRequest.status === "pending" && (
                <div className="p-4 bg-yellow-50 dark:bg-yellow-950/20 rounded-lg border border-yellow-200 dark:border-yellow-800">
                  <p className="text-sm text-yellow-800 dark:text-yellow-300 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                    <span>このリクエストは現在承認待ちです。予約代行が承認すると確認連絡が届きます。</span>
                  </p>
                </div>
              )}

              {selectedReservationRequest.status === "approved" && (
                <div className="p-4 bg-blue-50 dark:bg-blue-950/20 rounded-lg border border-blue-200 dark:border-blue-800">
                  <p className="text-sm text-blue-800 dark:text-blue-300 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                    <span>予約代行から承認されました。確定連絡を行うと、予約代行に最終確認の依頼が送信されます。</span>
                  </p>
                </div>
              )}

              {selectedReservationRequest.status === "pending_confirmation" && (
                <div className="p-4 bg-cyan-50 dark:bg-cyan-950/20 rounded-lg border border-cyan-200 dark:border-cyan-800">
                  <p className="text-sm text-cyan-800 dark:text-cyan-300 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                    <span>確定申込を送信しました。予約代行の最終確認をお待ちください。</span>
                  </p>
                </div>
              )}

              {selectedReservationRequest.estimatedCost !== undefined && selectedReservationRequest.estimatedCost !== null && (
                <div className="p-4 bg-green-50 dark:bg-green-950/20 rounded-lg border border-green-200 dark:border-green-800">
                  <div className="flex items-center gap-2">
                    <DollarSign className="w-5 h-5 text-green-700 dark:text-green-400" />
                    <div>
                      <p className="text-sm font-medium text-green-700 dark:text-green-400">承認金額</p>
                      <p className="text-lg font-bold text-green-800 dark:text-green-300">
                        ¥{selectedReservationRequest.estimatedCost.toLocaleString()}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setReservationDetailOpen(false)}
              data-testid="button-close-reservation-detail"
            >
              閉じる
            </Button>
            {selectedReservationRequest && selectedReservationRequest.status === "approved" && (
              <Button
                onClick={() => {
                  if (selectedReservationRequest) {
                    requestConfirmationMutation.mutate(selectedReservationRequest.id);
                  }
                }}
                disabled={requestConfirmationMutation.isPending}
                data-testid="button-request-confirmation-detail"
              >
                {requestConfirmationMutation.isPending ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    送信中...
                  </>
                ) : (
                  <>
                    <CheckCircle className="w-4 h-4 mr-2" />
                    確定連絡
                  </>
                )}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
