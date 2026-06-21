import React, { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { motion, AnimatePresence } from "framer-motion";
import { 
  Zap, 
  Cable, 
  CheckCircle2, 
  XCircle, 
  ChevronDown, 
  Download, 
  Clock,
  ArrowRight,
  Info,
  RefreshCcw,
  Activity
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";

import { 
  useCalculate, 
  useGetCalculationHistory, 
  getGetCalculationHistoryQueryKey 
} from "@workspace/api-client-react";
import type { 
  CalculationInput,
  CalculationResult,
  CableSizeOption
} from "@workspace/api-client-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";

const formSchema = z.object({
  loadType: z.enum(["current", "power"]),
  currentAmps: z.coerce.number().positive("Current must be positive").optional().or(z.literal(0)),
  powerValue: z.coerce.number().positive("Power must be positive").optional().or(z.literal(0)),
  powerUnit: z.enum(["kW", "HP"]),
  voltage: z.coerce.number().positive("Voltage must be positive").optional().or(z.literal(0)),
  powerFactor: z.coerce.number().min(0.1).max(1).optional().or(z.literal(0)),
  systemType: z.enum(["single_phase", "three_phase"]),
  cableLength: z.coerce.number().positive("Length must be positive"),
  conductorMaterial: z.enum(["copper", "aluminum"]),
  permissibleVoltageDropPct: z.coerce.number().refine(val => val === 3 || val === 5, {
    message: "Must be 3 or 5",
  }),
}).superRefine((data, ctx) => {
  if (data.loadType === "current" && !data.currentAmps) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Current is required",
      path: ["currentAmps"],
    });
  }
  if (data.loadType === "power") {
    if (!data.powerValue) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Power is required",
        path: ["powerValue"],
      });
    }
    if (!data.voltage) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Voltage is required",
        path: ["voltage"],
      });
    }
    if (!data.powerFactor) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Power factor is required",
        path: ["powerFactor"],
      });
    }
  }
});

type FormValues = z.infer<typeof formSchema>;

export default function Home() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  const calculateMutation = useCalculate();
  const historyQuery = useGetCalculationHistory();
  
  const [currentStep, setCurrentStep] = useState<1 | 2>(1);
  const [calculationResult, setCalculationResult] = useState<{ result: CalculationResult; id: number } | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [evalTableOpen, setEvalTableOpen] = useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      loadType: "current",
      currentAmps: 0,
      powerValue: 0,
      powerUnit: "kW",
      voltage: 230,
      powerFactor: 0.8,
      systemType: "single_phase",
      cableLength: 10,
      conductorMaterial: "copper",
      permissibleVoltageDropPct: 3,
    },
  });

  const loadType = form.watch("loadType");
  const powerUnit = form.watch("powerUnit");
  const systemType = form.watch("systemType");

  // Update default voltage when system type changes
  React.useEffect(() => {
    if (systemType === "single_phase") {
      form.setValue("voltage", 230);
    } else {
      form.setValue("voltage", 415);
    }
  }, [systemType, form]);

  const onSubmit = (values: FormValues) => {
    const input: CalculationInput = {
      loadType: values.loadType as "current" | "power",
      systemType: values.systemType as "single_phase" | "three_phase",
      cableLength: values.cableLength,
      conductorMaterial: values.conductorMaterial as "copper" | "aluminum",
      permissibleVoltageDropPct: values.permissibleVoltageDropPct as 3 | 5,
    };

    if (values.loadType === "current") {
      input.currentAmps = values.currentAmps;
    } else {
      if (values.powerUnit === "kW") {
        input.powerKw = values.powerValue;
      } else {
        input.powerHp = values.powerValue;
      }
      input.voltage = values.voltage;
      input.powerFactor = values.powerFactor;
    }

    calculateMutation.mutate({ data: input }, {
      onSuccess: (data) => {
        setCalculationResult({ result: data.result, id: data.id });
        queryClient.invalidateQueries({ queryKey: getGetCalculationHistoryQueryKey() });
        setTimeout(() => {
          document.getElementById('results-panel')?.scrollIntoView({ behavior: 'smooth' });
        }, 100);
      },
      onError: (error: any) => {
        toast({
          title: "Calculation Failed",
          description: error.message || "An error occurred during calculation.",
          variant: "destructive"
        });
      }
    });
  };

  const loadHistoryItem = (record: any) => {
    const input = record.input;
    form.reset({
      loadType: input.loadType,
      currentAmps: input.currentAmps || 0,
      powerValue: input.powerKw || input.powerHp || 0,
      powerUnit: input.powerKw ? "kW" : "HP",
      voltage: input.voltage || (input.systemType === "single_phase" ? 230 : 415),
      powerFactor: input.powerFactor || 0.8,
      systemType: input.systemType,
      cableLength: input.cableLength,
      conductorMaterial: input.conductorMaterial,
      permissibleVoltageDropPct: input.permissibleVoltageDropPct,
    });
    setCalculationResult({ result: record.result, id: record.id });
    setCurrentStep(2);
    setHistoryOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDownloadPdf = (id: number) => {
    window.open(`/api/calculations/${id}/pdf`, '_blank');
  };

  return (
    <div className="min-h-screen w-full bg-background pb-20">
      {/* Header */}
      <header className="bg-card border-b border-border py-6 px-4 md:px-8 sticky top-0 z-10 shadow-sm">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center text-primary">
              <Zap className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-card-foreground">IS 732 Cable Sizer</h1>
              <p className="text-xs text-muted-foreground font-medium">Professional Voltage Drop Calculator</p>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-8 md:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Main Form Area */}
          <div className="lg:col-span-12">
            <Card className="border-border shadow-md overflow-hidden">
              <div className="flex border-b border-border bg-muted/30">
                <button 
                  onClick={() => setCurrentStep(1)}
                  className={`flex-1 py-4 px-6 text-sm font-medium flex items-center justify-center gap-2 transition-colors ${currentStep === 1 ? 'bg-card text-primary border-b-2 border-primary' : 'text-muted-foreground hover:text-foreground'}`}
                >
                  <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs ${currentStep === 1 ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>1</span>
                  Load Details
                </button>
                <button 
                  onClick={() => setCurrentStep(2)}
                  className={`flex-1 py-4 px-6 text-sm font-medium flex items-center justify-center gap-2 transition-colors ${currentStep === 2 ? 'bg-card text-primary border-b-2 border-primary' : 'text-muted-foreground hover:text-foreground'}`}
                >
                  <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs ${currentStep === 2 ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>2</span>
                  System & Installation
                </button>
              </div>

              <CardContent className="p-0">
                <Form {...form}>
                  <form onSubmit={form.handleSubmit(onSubmit)} className="p-6 md:p-8">
                    <AnimatePresence mode="wait">
                      {currentStep === 1 && (
                        <motion.div
                          key="step1"
                          initial={{ opacity: 0, x: -20 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: 20 }}
                          transition={{ duration: 0.2 }}
                          className="space-y-8"
                        >
                          <FormField
                            control={form.control}
                            name="loadType"
                            render={({ field }) => (
                              <FormItem className="space-y-3">
                                <FormLabel className="text-base font-semibold">Calculation Method</FormLabel>
                                <FormControl>
                                  <RadioGroup
                                    onValueChange={field.onChange}
                                    defaultValue={field.value}
                                    className="grid grid-cols-1 sm:grid-cols-2 gap-4"
                                  >
                                    <FormItem>
                                      <FormControl>
                                        <div className="relative">
                                          <RadioGroupItem value="current" id="current" className="peer sr-only" />
                                          <Label htmlFor="current" className="flex flex-col items-center justify-between rounded-xl border-2 border-muted bg-card p-4 hover:bg-accent hover:text-accent-foreground peer-data-[state=checked]:border-primary peer-data-[state=checked]:bg-primary/5 cursor-pointer transition-all">
                                            <Activity className="mb-3 h-6 w-6 text-primary" />
                                            <span className="font-medium">Enter Current (A)</span>
                                          </Label>
                                        </div>
                                      </FormControl>
                                    </FormItem>
                                    <FormItem>
                                      <FormControl>
                                        <div className="relative">
                                          <RadioGroupItem value="power" id="power" className="peer sr-only" />
                                          <Label htmlFor="power" className="flex flex-col items-center justify-between rounded-xl border-2 border-muted bg-card p-4 hover:bg-accent hover:text-accent-foreground peer-data-[state=checked]:border-primary peer-data-[state=checked]:bg-primary/5 cursor-pointer transition-all">
                                            <Zap className="mb-3 h-6 w-6 text-primary" />
                                            <span className="font-medium">Enter Power (kW/HP)</span>
                                          </Label>
                                        </div>
                                      </FormControl>
                                    </FormItem>
                                  </RadioGroup>
                                </FormControl>
                              </FormItem>
                            )}
                          />

                          <div className="p-6 bg-muted/40 rounded-xl border border-border">
                            {loadType === "current" ? (
                              <FormField
                                control={form.control}
                                name="currentAmps"
                                render={({ field }) => (
                                  <FormItem>
                                    <div className="flex items-center gap-2 mb-2">
                                      <FormLabel>Design Current</FormLabel>
                                      <Tooltip>
                                        <TooltipTrigger type="button"><Info className="w-4 h-4 text-muted-foreground" /></TooltipTrigger>
                                        <TooltipContent><p>The maximum continuous current the circuit is designed to carry.</p></TooltipContent>
                                      </Tooltip>
                                    </div>
                                    <div className="flex gap-2">
                                      <FormControl>
                                        <Input type="number" step="0.1" {...field} className="text-lg bg-card" />
                                      </FormControl>
                                      <div className="flex items-center justify-center px-4 bg-muted border border-border rounded-md font-medium text-muted-foreground">Amps</div>
                                    </div>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                            ) : (
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <FormField
                                  control={form.control}
                                  name="powerValue"
                                  render={({ field }) => (
                                    <FormItem>
                                      <div className="flex items-center gap-2 mb-2">
                                        <FormLabel>Connected Load</FormLabel>
                                        <Tooltip>
                                          <TooltipTrigger type="button"><Info className="w-4 h-4 text-muted-foreground" /></TooltipTrigger>
                                          <TooltipContent><p>Total power requirement of the equipment.</p></TooltipContent>
                                        </Tooltip>
                                      </div>
                                      <div className="flex gap-2">
                                        <FormControl>
                                          <Input type="number" step="0.1" {...field} className="text-lg bg-card" />
                                        </FormControl>
                                        <FormField
                                          control={form.control}
                                          name="powerUnit"
                                          render={({ field: unitField }) => (
                                            <Select onValueChange={unitField.onChange} defaultValue={unitField.value}>
                                              <SelectTrigger className="w24 bg-card">
                                                <SelectValue />
                                              </SelectTrigger>
                                              <SelectContent>
                                                <SelectItem value="kW">kW</SelectItem>
                                                <SelectItem value="HP">HP</SelectItem>
                                              </SelectContent>
                                            </Select>
                                          )}
                                        />
                                      </div>
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />
                                
                                <FormField
                                  control={form.control}
                                  name="voltage"
                                  render={({ field }) => (
                                    <FormItem>
                                      <div className="flex items-center gap-2 mb-2">
                                        <FormLabel>System Voltage</FormLabel>
                                        <Tooltip>
                                          <TooltipTrigger type="button"><Info className="w-4 h-4 text-muted-foreground" /></TooltipTrigger>
                                          <TooltipContent><p>Operating voltage (usually 230V for 1-ph, 415V for 3-ph).</p></TooltipContent>
                                        </Tooltip>
                                      </div>
                                      <div className="flex gap-2">
                                        <FormControl>
                                          <Input type="number" {...field} className="text-lg bg-card" />
                                        </FormControl>
                                        <div className="flex items-center justify-center px-4 bg-muted border border-border rounded-md font-medium text-muted-foreground">Volts</div>
                                      </div>
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />

                                <FormField
                                  control={form.control}
                                  name="powerFactor"
                                  render={({ field }) => (
                                    <FormItem>
                                      <div className="flex items-center gap-2 mb-2">
                                        <FormLabel>Power Factor</FormLabel>
                                        <Tooltip>
                                          <TooltipTrigger type="button"><Info className="w-4 h-4 text-muted-foreground" /></TooltipTrigger>
                                          <TooltipContent><p>Ratio of real power to apparent power. Default 0.8 for typical motor loads.</p></TooltipContent>
                                        </Tooltip>
                                      </div>
                                      <FormControl>
                                        <Input type="number" step="0.01" min="0.1" max="1" {...field} className="text-lg bg-card" />
                                      </FormControl>
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />
                              </div>
                            )}
                          </div>

                          <div className="flex justify-end pt-4">
                            <Button type="button" size="lg" onClick={() => setCurrentStep(2)} className="gap-2">
                              Next Step <ArrowRight className="w-4 h-4" />
                            </Button>
                          </div>
                        </motion.div>
                      )}

                      {currentStep === 2 && (
                        <motion.div
                          key="step2"
                          initial={{ opacity: 0, x: 20 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: -20 }}
                          transition={{ duration: 0.2 }}
                          className="space-y-8"
                        >
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <FormField
                              control={form.control}
                              name="systemType"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>System Type</FormLabel>
                                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                                    <FormControl>
                                      <SelectTrigger className="h-12 bg-card text-base">
                                        <SelectValue placeholder="Select system type" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      <SelectItem value="single_phase">Single-phase (230V)</SelectItem>
                                      <SelectItem value="three_phase">Three-phase (415V)</SelectItem>
                                    </SelectContent>
                                  </Select>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            <FormField
                              control={form.control}
                              name="conductorMaterial"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Conductor Material</FormLabel>
                                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                                    <FormControl>
                                      <SelectTrigger className="h-12 bg-card text-base">
                                        <SelectValue placeholder="Select material" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      <SelectItem value="copper">Copper</SelectItem>
                                      <SelectItem value="aluminum">Aluminum</SelectItem>
                                    </SelectContent>
                                  </Select>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            <FormField
                              control={form.control}
                              name="cableLength"
                              render={({ field }) => (
                                <FormItem>
                                  <div className="flex items-center gap-2 mb-2">
                                    <FormLabel>Cable Length (One-way)</FormLabel>
                                    <Tooltip>
                                      <TooltipTrigger type="button"><Info className="w-4 h-4 text-muted-foreground" /></TooltipTrigger>
                                      <TooltipContent><p>Distance from source to load in meters.</p></TooltipContent>
                                    </Tooltip>
                                  </div>
                                  <div className="flex gap-2">
                                    <FormControl>
                                      <Input type="number" {...field} className="h-12 text-lg bg-card" />
                                    </FormControl>
                                    <div className="flex items-center justify-center px-4 bg-muted border border-border rounded-md font-medium text-muted-foreground">Meters</div>
                                  </div>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            <FormField
                              control={form.control}
                              name="permissibleVoltageDropPct"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Permissible Voltage Drop</FormLabel>
                                  <Select onValueChange={(val) => field.onChange(parseInt(val))} defaultValue={field.value.toString()}>
                                    <FormControl>
                                      <SelectTrigger className="h-12 bg-card text-base">
                                        <SelectValue placeholder="Select limit" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      <SelectItem value="3">3% — Lighting circuits</SelectItem>
                                      <SelectItem value="5">5% — Power circuits (IS 732)</SelectItem>
                                    </SelectContent>
                                  </Select>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />
                          </div>

                          <div className="flex justify-between pt-4 border-t border-border">
                            <Button type="button" variant="outline" size="lg" onClick={() => setCurrentStep(1)}>
                              Back
                            </Button>
                            <Button 
                              type="submit" 
                              size="lg" 
                              className="gap-2 px-8 font-semibold"
                              disabled={calculateMutation.isPending}
                            >
                              {calculateMutation.isPending ? (
                                <RefreshCcw className="w-5 h-5 animate-spin" />
                              ) : (
                                <Cable className="w-5 h-5" />
                              )}
                              Calculate Cable Size
                            </Button>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </form>
                </Form>
              </CardContent>
            </Card>

            {/* Results Section */}
            {calculationResult && (
              <motion.div 
                id="results-panel"
                initial={{ opacity: 0, y: 40 }}
                animate={{ opacity: 1, y: 0 }}
                className="mt-8 space-y-6"
              >
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-2xl font-bold">Calculation Results</h2>
                  <Button variant="outline" size="sm" onClick={() => handleDownloadPdf(calculationResult.id)} className="gap-2">
                    <Download className="w-4 h-4" /> Export PDF
                  </Button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <Card className="border-primary/50 shadow-md bg-primary/5 md:col-span-1 flex flex-col justify-center items-center text-center p-6">
                    <div className="w-12 h-12 bg-primary/20 rounded-full flex items-center justify-center mb-4">
                      <Cable className="w-6 h-6 text-primary" />
                    </div>
                    <CardDescription className="text-sm font-medium uppercase tracking-wider mb-2">Recommended Size</CardDescription>
                    <div className="flex items-baseline gap-1">
                      <span className="text-6xl font-black tracking-tighter text-primary">{calculationResult.result.recommendedCableSizeMm2}</span>
                      <span className="text-xl font-bold text-primary/70">mm²</span>
                    </div>
                    <p className="text-sm text-muted-foreground mt-2 capitalize">{calculationResult.result.conductorMaterial} conductor</p>
                  </Card>

                  <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Card className="shadow-sm">
                      <CardHeader className="pb-2">
                        <CardTitle className="text-base font-semibold flex items-center gap-2">
                          <Activity className="w-4 h-4 text-muted-foreground" />
                          Voltage Drop
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="flex items-end justify-between">
                          <div>
                            <span className="text-3xl font-bold">{calculationResult.result.voltageDropPct.toFixed(2)}%</span>
                            <p className="text-sm text-muted-foreground">{calculationResult.result.voltageDropVolts.toFixed(2)} V</p>
                          </div>
                          <Badge variant={calculationResult.result.voltageDropPct <= calculationResult.result.permissibleVoltageDropPct ? "default" : "destructive"} className="px-3 py-1 text-sm bg-green-500 hover:bg-green-600 text-white">
                            {calculationResult.result.voltageDropPct <= calculationResult.result.permissibleVoltageDropPct ? (
                              <span className="flex items-center gap-1"><CheckCircle2 className="w-3 h-3"/> PASS</span>
                            ) : (
                              <span className="flex items-center gap-1"><XCircle className="w-3 h-3"/> FAIL</span>
                            )}
                          </Badge>
                        </div>
                        <div className="mt-4 pt-4 border-t border-border flex justify-between text-xs text-muted-foreground">
                          <span>Limit: {calculationResult.result.permissibleVoltageDropPct}%</span>
                          <span>Based on IS 732</span>
                        </div>
                      </CardContent>
                    </Card>

                    <Card className="shadow-sm">
                      <CardHeader className="pb-2">
                        <CardTitle className="text-base font-semibold flex items-center gap-2">
                          <Zap className="w-4 h-4 text-muted-foreground" />
                          Current Capacity
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="flex items-end justify-between">
                          <div>
                            <span className="text-3xl font-bold">{calculationResult.result.capacityAmps} A</span>
                            <p className="text-sm text-muted-foreground">Design load: {calculationResult.result.calculatedCurrentAmps.toFixed(1)} A</p>
                          </div>
                          <Badge variant={calculationResult.result.capacityCheck === "pass" ? "default" : "destructive"} className="px-3 py-1 text-sm bg-green-500 hover:bg-green-600 text-white">
                            {calculationResult.result.capacityCheck === "pass" ? (
                              <span className="flex items-center gap-1"><CheckCircle2 className="w-3 h-3"/> PASS</span>
                            ) : (
                              <span className="flex items-center gap-1"><XCircle className="w-3 h-3"/> FAIL</span>
                            )}
                          </Badge>
                        </div>
                        <div className="mt-4 pt-4 border-t border-border flex justify-between text-xs text-muted-foreground">
                          <span>Safe margin provided</span>
                          <span>At {calculationResult.result.systemVoltage}V</span>
                        </div>
                      </CardContent>
                    </Card>
                  </div>
                </div>

                <div className="bg-muted/50 rounded-lg p-5 border border-border text-center">
                  <p className="text-lg font-medium text-foreground">{calculationResult.result.summary}</p>
                </div>

                <Collapsible open={evalTableOpen} onOpenChange={setEvalTableOpen} className="border border-border rounded-lg overflow-hidden bg-card">
                  <CollapsibleTrigger asChild>
                    <Button variant="ghost" className="flex w-full justify-between items-center p-4 h-auto rounded-none hover:bg-muted/50">
                      <span className="font-semibold">Detailed Size Evaluation Matrix</span>
                      <ChevronDown className={`w-5 h-5 transition-transform duration-200 ${evalTableOpen ? 'rotate-180' : ''}`} />
                    </Button>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader className="bg-muted/50">
                          <TableRow>
                            <TableHead>Size (mm²)</TableHead>
                            <TableHead>Capacity (A)</TableHead>
                            <TableHead>Drop (V)</TableHead>
                            <TableHead>Drop (%)</TableHead>
                            <TableHead className="text-center">Current Rating</TableHead>
                            <TableHead className="text-center">Voltage Drop</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {calculationResult.result.allSizesEvaluated.map((size: CableSizeOption) => (
                            <TableRow key={size.sizeMm2} className={size.sizeMm2 === calculationResult.result.recommendedCableSizeMm2 ? "bg-primary/5 font-medium" : ""}>
                              <TableCell>{size.sizeMm2}</TableCell>
                              <TableCell>{size.capacityAmps}</TableCell>
                              <TableCell>{size.voltageDropVolts.toFixed(2)}</TableCell>
                              <TableCell>{size.voltageDropPct.toFixed(2)}%</TableCell>
                              <TableCell className="text-center">
                                {size.meetsCurrentRating ? <CheckCircle2 className="w-4 h-4 mx-auto text-green-500" /> : <XCircle className="w-4 h-4 mx-auto text-destructive" />}
                              </TableCell>
                              <TableCell className="text-center">
                                {size.meetsVoltageDrop ? <CheckCircle2 className="w-4 h-4 mx-auto text-green-500" /> : <XCircle className="w-4 h-4 mx-auto text-destructive" />}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </CollapsibleContent>
                </Collapsible>
                
                <p className="text-xs text-muted-foreground mt-4 text-center">
                  Formula assumptions: Resistivity values (Copper: 0.0175 Ω·mm²/m, Aluminum: 0.0282 Ω·mm²/m). Standard: IS 732.
                </p>
              </motion.div>
            )}
          </div>
        </div>
      </main>

      {/* History Section */}
      <div className="fixed bottom-0 left-0 right-0 bg-card border-t border-border shadow-[0_-4px_20px_rgba(0,0,0,0.05)] z-20">
        <Collapsible open={historyOpen} onOpenChange={setHistoryOpen}>
          <div className="max-w-4xl mx-auto px-4">
            <CollapsibleTrigger asChild>
              <Button variant="ghost" className="flex w-full justify-between items-center py-3 h-auto hover:bg-transparent px-0">
                <div className="flex items-center gap-2 font-semibold text-foreground">
                  <Clock className="w-4 h-4 text-primary" />
                  Recent Calculations
                </div>
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <span className="hidden sm:inline">Click to view history</span>
                  <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${historyOpen ? 'rotate-180' : ''}`} />
                </div>
              </Button>
            </CollapsibleTrigger>
            
            <CollapsibleContent className="pb-4">
              <div className="flex gap-4 overflow-x-auto py-2 snap-x hide-scrollbar">
                {historyQuery.isLoading ? (
                  Array(3).fill(0).map((_, i) => (
                    <Skeleton key={i} className="min-w-[280px] h-[100px] rounded-xl" />
                  ))
                ) : historyQuery.data && historyQuery.data.length > 0 ? (
                  historyQuery.data.map((record) => (
                    <div 
                      key={record.id} 
                      onClick={() => loadHistoryItem(record)}
                      className="min-w-[280px] sm:min-w-[320px] bg-muted/40 border border-border rounded-xl p-4 cursor-pointer hover:bg-muted/80 hover:border-primary/50 transition-all snap-start flex flex-col justify-between"
                    >
                      <div className="flex justify-between items-start mb-3">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-lg text-primary">{record.result.recommendedCableSizeMm2} mm²</span>
                          <Badge variant="outline" className="text-[10px] uppercase bg-card">{record.input.conductorMaterial}</Badge>
                        </div>
                        <Badge variant={record.result.capacityCheck === "pass" ? "default" : "destructive"} className={`text-[10px] px-1.5 py-0 ${record.result.capacityCheck === "pass" ? 'bg-green-500' : ''}`}>
                          VD: {record.result.voltageDropPct.toFixed(1)}%
                        </Badge>
                      </div>
                      <div className="text-xs text-muted-foreground flex justify-between items-center">
                        <span className="truncate pr-2">
                          {record.input.loadType === 'current' 
                            ? `${record.input.currentAmps}A` 
                            : `${record.input.powerKw ? record.input.powerKw + 'kW' : record.input.powerHp + 'HP'}`} 
                          {' · '}{record.input.cableLength}m
                        </span>
                        <span>{new Date(record.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="w-full text-center py-6 text-sm text-muted-foreground bg-muted/20 rounded-xl border border-dashed border-border">
                    No recent calculations found
                  </div>
                )}
              </div>
            </CollapsibleContent>
          </div>
        </Collapsible>
      </div>

      {/* Label component since we don't have it directly imported but used it in RadioGroup */}
      <style dangerouslySetInnerHTML={{__html: `
        .hide-scrollbar::-webkit-scrollbar {
          display: none;
        }
        .hide-scrollbar {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
      `}} />
    </div>
  );
}

// Simple label component fallback for radio group
const Label = React.forwardRef<HTMLLabelElement, React.LabelHTMLAttributes<HTMLLabelElement>>(
  ({ className, ...props }, ref) => (
    <label
      ref={ref}
      className={`text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 ${className}`}
      {...props}
    />
  )
)
Label.displayName = "Label"
